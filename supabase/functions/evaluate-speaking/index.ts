// evaluate-speaking: the AI Speaking examiner.
//
// Two actions:
//
// 1) POST { action: "evaluate", mode, responses: Response[], test_id?, time_spent_seconds? }
//    mode: "diagnostic"  1-minute Quick Band Check recording (usable before the paywall, rate limited)
//          "practice"    single question or cue card (needs trial/Pro)
//          "full_exam"   full 3-part Speaking test: Part 1, Part 2 cue card, Part 3 (needs trial/Pro,
//                        uses one speaking credit; refunded if scoring fails)
//    Response: { part: 1|2|3, question: string, audio_path?: string, audio_base64?: string,
//                mime_type?: string, duration_seconds?: number }
//    audio_path is the object path inside the private "speaking-recordings" bucket and must
//    start with "<user id>/". audio_base64 is accepted for short clips (<= 8 MB).
//
// 2) POST { action: "part3_questions", cue_card: string, part2: Response }
//    Transcribes the Part 2 talk and returns 4 dynamic Part 3 follow-up questions that build on it.
//
// Pipeline (one audio file per AI call):
//   a) each recording -> Gemini audio pass: verbatim transcript (fillers kept), speech detected,
//      clarity score 0-100, mispronounced words, long pauses
//   b) anti-gaming: silent audio or fewer than 5 transcript words -> overall_band 0.0, is_valid_attempt false
//   c) transcripts + acoustic metrics -> Gemini examiner: 4 criteria (text only)
//   d) backend computes overall band (official rounding), saves attempt, vault items, weakness.

import { clampCriterion, officialBand } from "../_shared/band.ts";
import { requireActivePlan, requireDiagnosticAllowance } from "../_shared/entitlement.ts";
import { bytesToBase64, geminiJson } from "../_shared/gemini.ts";
import { HttpError, json, readJson, serve } from "../_shared/http.ts";
import { bumpWeakness, cleanVaultItems, saveVaultItems } from "../_shared/learning.ts";
import { adminClient, requireUser } from "../_shared/supabase.ts";
import { analyzeFillers, countWords } from "../_shared/text.ts";

type Mode = "diagnostic" | "practice" | "full_exam";
type SpeakingResponse = {
  part?: number;
  question?: string;
  audio_path?: string;
  audio_base64?: string;
  mime_type?: string;
  duration_seconds?: number;
};
type Body = {
  action?: "evaluate" | "part3_questions";
  mode?: Mode;
  responses?: SpeakingResponse[];
  test_id?: string;
  time_spent_seconds?: number;
  cue_card?: string;
  part2?: SpeakingResponse;
};

const BUCKET = "speaking-recordings";
const MAX_CLIP_BYTES = 15 * 1024 * 1024;
const MAX_INLINE_BYTES = 8 * 1024 * 1024;
const MIN_TRANSCRIPT_WORDS = 5;
const MIN_TOTAL_SECONDS = 3;
const MAX_RESPONSES = 16;

const CRITERIA = ["fluency_coherence", "lexical_resource", "grammar_accuracy", "pronunciation"] as const;
type Criterion = (typeof CRITERIA)[number];
const WEAKNESS_TAGS = [
  "speaking_fluency_hesitation",
  "speaking_filler_words",
  "speaking_pronunciation",
  "speaking_vocabulary_repetition",
  "speaking_grammar_tenses",
  "speaking_answer_development",
];

// ---------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------

function mimeFor(path: string | undefined, given: string | undefined): string {
  const ext = (path ?? "").split(".").pop()?.toLowerCase();
  const byExt: Record<string, string> = {
    m4a: "audio/mp4",
    mp4: "audio/mp4",
    aac: "audio/aac",
    mp3: "audio/mp3",
    wav: "audio/wav",
    ogg: "audio/ogg",
    webm: "audio/webm",
    flac: "audio/flac",
    "3gp": "audio/3gpp",
  };
  if (ext && byExt[ext]) return byExt[ext];
  if (given === "audio/m4a" || given === "audio/x-m4a") return "audio/mp4";
  return given && given.startsWith("audio/") ? given : "audio/mp4";
}

async function loadAudio(userId: string, r: SpeakingResponse): Promise<{ bytes: Uint8Array; mime: string; path: string | null }> {
  if (r.audio_path) {
    const path = r.audio_path.replace(/^\/+/, "");
    if (!path.startsWith(`${userId}/`) || path.includes("..")) {
      throw new HttpError(403, "bad_audio_path", "That recording doesn't belong to you.");
    }
    const { data, error } = await adminClient().storage.from(BUCKET).download(path);
    if (error || !data) throw new HttpError(404, "audio_not_found", "We couldn't find that recording. Please record it again.");
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (bytes.length > MAX_CLIP_BYTES) throw new HttpError(413, "audio_too_large", "That recording is too long to score.");
    return { bytes, mime: mimeFor(path, data.type), path };
  }
  if (r.audio_base64) {
    const clean = r.audio_base64.replace(/^data:[^,]+,/, "");
    if (clean.length * 0.75 > MAX_INLINE_BYTES) throw new HttpError(413, "audio_too_large", "Upload long recordings to storage first.");
    const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
    return { bytes, mime: mimeFor(undefined, r.mime_type), path: null };
  }
  throw new HttpError(400, "missing_audio", "A recording is missing.");
}

type ClipAnalysis = {
  part: number;
  question: string;
  audio_path: string | null;
  duration_seconds: number | null;
  transcript: string;
  word_count: number;
  speech_detected: boolean;
  clarity_score: number | null;
  long_pauses: number;
  mispronounced_words: { word: string; phonetic_tip: string }[];
  delivery_notes: string;
};

const AUDIO_SYSTEM = `You are a speech assessment engine for IELTS Speaking practice. You receive ONE audio recording of a student answering a question.
Return ONLY JSON:
{
  "speech_detected": true,
  "transcript": "verbatim transcript",
  "clarity_score": 0-100,
  "long_pauses": 0,
  "mispronounced_words": [ { "word": "environment", "phonetic_tip": "Stress the second syllable: en-VY-ruhn-muhnt" } ],
  "delivery_notes": "1-2 sentences on pace, rhythm, word stress and intonation"
}
Rules:
- Transcribe EXACTLY what is said, word for word, including fillers (um, uh, er, like, you know) and repetitions. Do not correct grammar. Do not add words that were not spoken.
- If the recording is silent, only noise, music, or contains no intelligible English speech, set speech_detected to false and transcript to "". Never invent a transcript.
- clarity_score measures intelligibility, word stress and rhythm on a 0-100 scale (90+ very clear, 80-89 clear with minor issues, 70-79 generally clear, 60-69 effort needed at times, below 60 often hard to understand). NEVER penalise a regional accent (Pakistani, Indian, etc.) as long as words are intelligible.
- long_pauses: number of silences longer than about 2 seconds in the middle of speech.
- mispronounced_words: up to 6 words that were genuinely unclear or wrongly stressed, each with a short plain-English tip. Empty list if none.`;

async function analyzeClip(userId: string, r: SpeakingResponse, index: number): Promise<ClipAnalysis> {
  const audio = await loadAudio(userId, r);
  const part = [1, 2, 3].includes(Number(r.part)) ? Number(r.part) : 1;
  const question = String(r.question ?? "").slice(0, 1000);
  const duration = Number.isFinite(Number(r.duration_seconds)) ? Math.max(0, Number(r.duration_seconds)) : null;

  // A few KB of audio, or under 1.5 s, can't hold an answer: skip the AI call entirely.
  if (audio.bytes.length < 4000 || (duration !== null && duration < 1.5)) {
    return { part, question, audio_path: audio.path, duration_seconds: duration, transcript: "", word_count: 0, speech_detected: false, clarity_score: null, long_pauses: 0, mispronounced_words: [], delivery_notes: "" };
  }

  const res = await geminiJson<{
    speech_detected?: boolean;
    transcript?: string;
    clarity_score?: number;
    long_pauses?: number;
    mispronounced_words?: { word?: string; phonetic_tip?: string }[];
    delivery_notes?: string;
  }>({
    system: AUDIO_SYSTEM,
    temperature: 0,
    thinking: "minimal",
    timeoutMs: 30_000,
    deadlineMs: 45_000,
    parts: [
      { text: `Recording ${index + 1}. IELTS Speaking Part ${part}. Question: ${question || "(not provided)"}` },
      { inline_data: { mime_type: audio.mime, data: bytesToBase64(audio.bytes) } },
    ],
  });

  const transcript = res.speech_detected === false ? "" : String(res.transcript ?? "").trim();
  const clarity = Number(res.clarity_score);
  return {
    part,
    question,
    audio_path: audio.path,
    duration_seconds: duration,
    transcript,
    word_count: countWords(transcript),
    speech_detected: res.speech_detected !== false && transcript.length > 0,
    clarity_score: Number.isFinite(clarity) ? Math.min(100, Math.max(0, Math.round(clarity))) : null,
    long_pauses: Math.max(0, Math.round(Number(res.long_pauses) || 0)),
    mispronounced_words: (Array.isArray(res.mispronounced_words) ? res.mispronounced_words : [])
      .filter((w) => w?.word)
      .slice(0, 6)
      .map((w) => ({ word: String(w.word), phonetic_tip: String(w.phonetic_tip ?? "") })),
    delivery_notes: String(res.delivery_notes ?? ""),
  };
}

// ---------------------------------------------------------------------------
// Examiner
// ---------------------------------------------------------------------------

const EXAMINER_SYSTEM = `You are a strict, certified Senior IELTS Speaking Examiner. You evaluate a student's spoken answers using BOTH their verbatim transcripts and the acoustic metrics from a speech assessment engine. Return ONLY valid JSON.

STRICT GRADING RULES
1. NEVER judge or penalise regional accents (Pakistani, Indian, etc.). Pronunciation is graded only on clarity, intelligibility, word stress and natural rhythm.
2. Score each criterion independently from 1.0 to 9.0 in 0.5 steps:
   - fluency_coherence: use the transcript AND words per minute, long pauses and filler words. Pausing to think of an idea is normal; pausing to search for basic words is penalised. Reward logical, developed answers with natural linking.
   - lexical_resource: topic vocabulary, paraphrasing, natural collocations. Do not reward memorised, robotic idioms.
   - grammar_accuracy: spoken grammar is judged a little more leniently than written, but check tense control, sentence variety and whether errors block meaning.
   - pronunciation: anchor to the average clarity_score and the mispronounced words: 90+ = 8.0-9.0, 80-89 = 7.0-7.5, 70-79 = 6.0-6.5, 60-69 = 5.0-5.5, below 60 = 4.5 or lower.
3. Memorised or off-topic answers: if an answer sounds scripted or ignores the question or cue card, cap fluency_coherence and lexical_resource at 5.5 and say so in the feedback.
4. Very short answers (a few words per question) cannot show range: score fluency_coherence and lexical_resource accordingly low.
5. Do NOT calculate an overall band. The backend does that.
6. For a full test, grade the whole performance across Part 1, Part 2 and Part 3 as one candidate, like a real examiner.

LANGUAGE: direct, encouraging, plain English. English only.

VAULT ITEMS: 3 to 8 short reusable lessons for the student's flashcard vault, taken from what they actually said: original_text (their phrase), corrected_text (natural Band 8 phrasing), explanation (one line), item_type (grammar | vocabulary | pronunciation | fluency).

TOP WEAKNESS TAG: exactly one of: ${WEAKNESS_TAGS.join(", ")}.

OUTPUT: raw JSON only, exactly this shape:
{
  "criteria_scores": { "fluency_coherence": 6.0, "lexical_resource": 6.0, "grammar_accuracy": 5.5, "pronunciation": 6.5 },
  "criteria_feedback": { "fluency_coherence": "1-2 sentences", "lexical_resource": "1-2 sentences", "grammar_accuracy": "1-2 sentences", "pronunciation": "1-2 sentences" },
  "memorised_or_off_topic": false,
  "grammar_and_vocab_fixes": [ { "spoken_phrase": "exact phrase from the transcript", "natural_upgrade": "how a Band 8 speaker says it", "reason": "short reason" } ],
  "pronunciation_drill_words": [ { "word": "environment", "phonetic_tip": "Stress the second syllable: en-VY-ruhn-muhnt" } ],
  "vault_items": [ { "item_type": "grammar", "original_text": "I am living here since 2019", "corrected_text": "I have lived here since 2019", "explanation": "Use present perfect with 'since'." } ],
  "top_weakness_tag": "speaking_filler_words",
  "actionable_next_step": "One concrete thing to practise next.",
  "band_8_sample_answer": "A natural, conversational Band 8.0 answer to the main question (the Part 2 cue card in a full test) using the student's own ideas. It must sound spoken, not like an essay."
}`;

type ExaminerResult = {
  criteria_scores?: Partial<Record<Criterion, number>>;
  criteria_feedback?: Partial<Record<Criterion, string>>;
  memorised_or_off_topic?: boolean;
  grammar_and_vocab_fixes?: unknown[];
  pronunciation_drill_words?: { word?: string; phonetic_tip?: string }[];
  vault_items?: unknown[];
  top_weakness_tag?: string;
  actionable_next_step?: string;
  band_8_sample_answer?: string;
};

function wordsPerMinute(clips: ClipAnalysis[]): number | null {
  const timed = clips.filter((c) => c.duration_seconds && c.duration_seconds > 0);
  const seconds = timed.reduce((a, c) => a + (c.duration_seconds ?? 0), 0);
  if (seconds < 5) return null;
  const words = timed.reduce((a, c) => a + c.word_count, 0);
  return Math.round((words / seconds) * 60);
}

function averageClarity(clips: ClipAnalysis[]): number | null {
  const scored = clips.filter((c) => c.clarity_score !== null && c.word_count > 0);
  if (scored.length === 0) return null;
  // Weight by words spoken so a long Part 2 counts more than a one-line Part 1 answer.
  const totalWords = scored.reduce((a, c) => a + c.word_count, 0);
  return Math.round(scored.reduce((a, c) => a + (c.clarity_score ?? 0) * c.word_count, 0) / totalWords);
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

async function part3Questions(userId: string, body: Body) {
  const cueCard = String(body.cue_card ?? "").trim();
  if (!cueCard || !body.part2) throw new HttpError(400, "missing_part2", "Send the cue card and the Part 2 recording.");
  const clip = await analyzeClip(userId, { ...body.part2, part: 2, question: cueCard }, 0);
  const res = await geminiJson<{ questions?: string[] }>({
    system: `You are an IELTS Speaking examiner moving from Part 2 to Part 3. Write 4 Part 3 discussion questions that follow on from the cue card topic and build on what the candidate actually said, moving from concrete to abstract (society, comparisons, causes, the future). Each question is one sentence, natural spoken English, no numbering. Return ONLY JSON: { "questions": ["...", "...", "...", "..."] }`,
    temperature: 0.6,
    thinking: "minimal",
    timeoutMs: 15_000,
    deadlineMs: 25_000,
    parts: [{ text: `CUE CARD:\n${cueCard}\n\nCANDIDATE'S PART 2 TRANSCRIPT:\n${clip.transcript || "(the candidate said almost nothing)"}` }],
  });
  const questions = (Array.isArray(res.questions) ? res.questions : []).map((q) => String(q).trim()).filter(Boolean).slice(0, 5);
  if (questions.length === 0) throw new HttpError(502, "ai_empty", "Couldn't prepare Part 3 questions. Please try again.");
  return json({ part2_transcript: clip.transcript, part2_word_count: clip.word_count, questions });
}

async function evaluate(userId: string, body: Body, mode: Mode) {
  const responses = Array.isArray(body.responses) ? body.responses.slice(0, MAX_RESPONSES) : [];
  if (responses.length === 0) throw new HttpError(400, "missing_responses", "No recordings were sent.");
  if (mode === "full_exam") {
    const parts = new Set(responses.map((r) => Number(r.part)));
    if (![1, 2, 3].every((p) => parts.has(p))) throw new HttpError(400, "incomplete_exam", "A full test needs answers for Part 1, Part 2 and Part 3.");
  }

  const db = adminClient();
  const reportedSeconds = responses.reduce((a, r) => a + (Number(r.duration_seconds) || 0), 0);
  const timeSpent = Math.max(0, Math.min(4 * 3600, Math.round(Number(body.time_spent_seconds) || reportedSeconds)));

  async function saveInvalid(reason: string, clips: ClipAnalysis[]) {
    const zero = Object.fromEntries(CRITERIA.map((c) => [c, 0]));
    const message = "We couldn't hear enough speech to score this. Speak clearly for the whole answer and try again.";
    const { data: attempt } = await db
      .from("user_attempts")
      .insert({
        user_id: userId,
        module: "speaking",
        mode,
        test_id: body.test_id ?? null,
        overall_band: 0,
        is_valid_attempt: false,
        criteria_scores_json: zero,
        ai_feedback_json: { invalid_reason: reason, message },
        transcript: clips.map((c) => c.transcript).join("\n\n") || null,
        word_count: clips.reduce((a, c) => a + c.word_count, 0),
        audio_paths: clips.map((c) => c.audio_path).filter(Boolean),
        time_spent_seconds: timeSpent,
      })
      .select("id")
      .single();
    return json({
      attempt_id: attempt?.id ?? null,
      is_valid_attempt: false,
      invalid_reason: reason,
      overall_band: 0.0,
      criteria_scores: zero,
      message,
      part_transcripts: clips.map((c) => ({ part: c.part, question: c.question, transcript: c.transcript, word_count: c.word_count })),
      vault_items: [],
    });
  }

  // Client-reported total under 3 s: treated as silent without calling the AI.
  if (reportedSeconds > 0 && reportedSeconds < MIN_TOTAL_SECONDS) return saveInvalid("too_short", []);

  // a) Acoustic + transcript pass, up to 8 clips at once (a full test is usually 8-10).
  //    Each call falls back to another model if one is busy.
  const clips: ClipAnalysis[] = [];
  for (let i = 0; i < responses.length; i += 8) {
    const batch = await Promise.all(responses.slice(i, i + 8).map((r, j) => analyzeClip(userId, r, i + j)));
    clips.push(...batch);
  }

  // b) Anti-gaming gate.
  const totalWords = clips.reduce((a, c) => a + c.word_count, 0);
  if (!clips.some((c) => c.speech_detected)) return saveInvalid("silent_audio", clips);
  if (totalWords < MIN_TRANSCRIPT_WORDS) return saveInvalid("too_few_words", clips);

  // c) Examiner pass on transcripts + metrics.
  const fullTranscript = clips.map((c) => c.transcript).join(" ");
  const fillers = analyzeFillers(fullTranscript);
  const wpm = wordsPerMinute(clips);
  const clarity = averageClarity(clips);
  const longPauses = clips.reduce((a, c) => a + c.long_pauses, 0);
  const mispronounced = [...new Map(clips.flatMap((c) => c.mispronounced_words).map((w) => [w.word.toLowerCase(), w])).values()].slice(0, 10);

  const testLabel = mode === "full_exam" ? "FULL IELTS SPEAKING TEST (Parts 1-3)" : mode === "diagnostic" ? "1-MINUTE DIAGNOSTIC ANSWER" : "SPEAKING PRACTICE";
  const clipText = clips
    .map((c, i) => [`--- Answer ${i + 1} (Part ${c.part}) ---`, `Question: ${c.question || "(not provided)"}`, `Duration: ${c.duration_seconds ?? "unknown"} s, words: ${c.word_count}, clarity: ${c.clarity_score ?? "n/a"}, long pauses: ${c.long_pauses}`, `Delivery notes: ${c.delivery_notes || "-"}`, `Transcript: ${c.transcript || "(no speech)"}`].join("\n"))
    .join("\n\n");
  const metrics = JSON.stringify({ pronunciation_score: clarity, words_per_minute: wpm, long_pauses: longPauses, filler_words: fillers.per_word, mispronounced_words: mispronounced });

  const result = await geminiJson<ExaminerResult>({
    system: EXAMINER_SYSTEM,
    temperature: 0.2,
    thinking: "low",
    timeoutMs: 45_000,
    deadlineMs: 65_000,
    parts: [{ text: `${testLabel}\n\nSPEECH ENGINE METRICS:\n${metrics}\n\n${clipText}` }],
  });

  const criteriaScores = Object.fromEntries(CRITERIA.map((c) => [c, clampCriterion(result.criteria_scores?.[c])])) as Record<Criterion, number>;
  const overall = officialBand(CRITERIA.map((c) => criteriaScores[c]));
  const topTag = WEAKNESS_TAGS.includes(String(result.top_weakness_tag)) ? String(result.top_weakness_tag) : null;

  const drillWords = [
    ...(Array.isArray(result.pronunciation_drill_words) ? result.pronunciation_drill_words : [])
      .filter((w) => w?.word)
      .map((w) => ({ word: String(w.word), phonetic_tip: String(w.phonetic_tip ?? "") })),
    ...mispronounced,
  ];
  const pronunciationDrillWords = [...new Map(drillWords.map((w) => [w.word.toLowerCase(), w])).values()].slice(0, 8);

  const feedback = {
    criteria_feedback: result.criteria_feedback ?? {},
    memorised_or_off_topic: Boolean(result.memorised_or_off_topic),
    filler_word_analysis: { count: fillers.count, words_detected: fillers.words_detected, per_word: fillers.per_word },
    words_per_minute: wpm,
    long_pauses: longPauses,
    pronunciation_score: clarity,
    grammar_and_vocab_fixes: Array.isArray(result.grammar_and_vocab_fixes) ? result.grammar_and_vocab_fixes.slice(0, 12) : [],
    pronunciation_drill_words: pronunciationDrillWords,
    actionable_next_step: result.actionable_next_step ?? "",
    band_8_sample_answer: result.band_8_sample_answer ?? "",
    part_transcripts: clips.map((c) => ({ part: c.part, question: c.question, transcript: c.transcript, word_count: c.word_count, duration_seconds: c.duration_seconds })),
  };

  const { data: attempt, error: attemptError } = await db
    .from("user_attempts")
    .insert({
      user_id: userId,
      module: "speaking",
      mode,
      test_id: body.test_id ?? null,
      overall_band: overall,
      is_valid_attempt: true,
      criteria_scores_json: criteriaScores,
      ai_feedback_json: feedback,
      top_weakness_tag: topTag,
      transcript: clips.map((c) => `Part ${c.part}: ${c.transcript}`).join("\n\n"),
      word_count: totalWords,
      audio_paths: clips.map((c) => c.audio_path).filter(Boolean),
      time_spent_seconds: timeSpent,
    })
    .select("id")
    .single();
  if (attemptError) console.error("[speaking] could not save attempt", attemptError.message);

  const vaultItems = await saveVaultItems(userId, "speaking", attempt?.id ?? null, cleanVaultItems(result.vault_items));
  await bumpWeakness(userId, "speaking", topTag);

  return json({
    attempt_id: attempt?.id ?? null,
    is_valid_attempt: true,
    overall_band: overall,
    criteria_scores: criteriaScores,
    top_weakness_tag: topTag,
    ...feedback,
    vault_items: vaultItems,
  });
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<Body>(req);

  if (body.action === "part3_questions") {
    await requireActivePlan(user);
    return part3Questions(user.id, body);
  }

  const mode: Mode = body.mode === "diagnostic" || body.mode === "full_exam" ? body.mode : "practice";
  if (mode === "diagnostic") {
    if ((body.responses?.length ?? 0) > 1) throw new HttpError(400, "too_many_responses", "The Quick Band Check takes one recording.");
    await requireDiagnosticAllowance(user.id, "speaking");
    return evaluate(user.id, body, mode);
  }

  await requireActivePlan(user);
  if (mode !== "full_exam") return evaluate(user.id, body, mode);

  // Full test: take a credit up front, give it back if scoring fails or no speech was heard
  // (a broken mic shouldn't cost a mock).
  const db = adminClient();
  const { data: ok, error } = await db.rpc("consume_speaking_credit", { p_user: user.id });
  if (error) throw new Error(error.message);
  if (!ok) throw new HttpError(402, "no_speaking_credits", "You've used all your full Speaking mocks for this billing period.");
  try {
    const res = await evaluate(user.id, body, mode);
    const result = await res.clone().json();
    if (!result?.is_valid_attempt) await db.rpc("refund_speaking_credit", { p_user: user.id });
    return res;
  } catch (err) {
    await db.rpc("refund_speaking_credit", { p_user: user.id });
    throw err;
  }
});
