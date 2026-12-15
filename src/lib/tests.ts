/**
 * Loading full tests (sample or public.tests_bank) and strict grading for Listening/Reading.
 */
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import type { Module } from "@/lib/dashboard";
import { listeningScriptFor, listeningSecondsFor } from "@/content/listening/audio";
import { recordSeen, testKey } from "@/lib/freshContent";
import { TFNG_CHOICES, part3ForTopic, isSampleId, sampleTest, type FullTest, type QuestionKind, type TestQuestion, type WritingTaskType } from "@/content/practiceTests";

const DEFAULT_LIMIT: Record<Module, number> = { listening: 8 * 60, reading: 20 * 60, writing: 40 * 60, speaking: 14 * 60 };

function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

/** Turns one tests_bank row into a FullTest. questions_json items may be strings or objects. */
export function testFromRow(row: Record<string, unknown>): FullTest {
  const module = (["listening", "reading", "writing", "speaking"].includes(str(row.module)) ? row.module : "reading") as Module;
  const rawQs = Array.isArray(row.questions_json) ? (row.questions_json as unknown[]) : [];
  const answers = Array.isArray(row.answers_json) ? (row.answers_json as unknown[]) : [];
  const explanations = Array.isArray(row.explanations_json) ? (row.explanations_json as unknown[]) : [];
  const tags = Array.isArray(row.skill_tags) ? (row.skill_tags as string[]) : [];
  const text = str(row.passage_or_prompt);
  const content = (row.content_json && typeof row.content_json === "object" ? row.content_json : {}) as Record<string, unknown>;

  // answers_json / explanations_json may be plain values by index, or objects like {id, answer}.
  const byId = (list: unknown[], q: Record<string, unknown>, i: number): unknown => {
    const hit = list.find((a) => a && typeof a === "object" && q.id != null && str((a as Record<string, unknown>).id) === str(q.id));
    return hit ?? list[i];
  };
  const unwrap = (v: unknown, keys: string[]): unknown => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return v;
    const o = v as Record<string, unknown>;
    for (const k of keys) if (o[k] != null) return o[k];
    return undefined;
  };

  const questions: TestQuestion[] = rawQs.map((q, i) => {
    const o = (q && typeof q === "object" ? q : { prompt: q }) as Record<string, unknown>;
    // "A. Tuesday" shows as "Tuesday"; the letter key still maps by position.
    const options = Array.isArray(o.options) ? (o.options as unknown[]).map((x) => str(x).replace(/^\s*[A-Ha-h][.)]\s+/, "")) : undefined;
    const rawAnswer = o.answer ?? o.correct_answer ?? unwrap(byId(answers, o, i), ["answer", "answers", "correct", "correct_answer", "value"]);
    const answerList = Array.isArray(rawAnswer) ? rawAnswer.map(str) : [str(rawAnswer)];
    let answer = answerList[0] ?? "";
    // An MCQ key may be an index or a letter (A-D).
    if (options && /^\d+$/.test(answer) && options[Number(answer)]) answer = options[Number(answer)];
    if (options && /^[A-Ha-h][.)]?$/.test(answer)) answer = options[answer.toUpperCase().charCodeAt(0) - 65] ?? answer;
    const typeRaw = str(o.type ?? o.kind).toLowerCase();
    let kind: QuestionKind = options?.length ? "mcq" : "gap";
    if (/tfng|true|ynng|yes/.test(typeRaw) || TFNG_CHOICES.some((c) => c.toLowerCase() === answer.toLowerCase())) kind = "tfng";
    if (kind === "tfng") answer = TFNG_CHOICES.find((c) => c.toLowerCase() === answer.toLowerCase()) ?? answer;
    const explanation = o.explanation ?? unwrap(byId(explanations, o, i), ["explanation", "trap_explanation", "text", "reason"]);
    return {
      id: str(o.id) || `q${i + 1}`,
      kind,
      prompt: str(o.question ?? o.prompt ?? o.statement ?? o.text),
      options: kind === "mcq" ? options : undefined,
      answer,
      accepted: kind === "mcq" ? [answer] : answerList,
      wordLimit: str(o.word_limit ?? o.wordLimit) || undefined,
      skill_tag: str(o.skill_tag) || tags[0] || `${module}_general`,
      explanation: str(explanation) || undefined,
    };
  });

  const taskType = (str(row.task_type) || guessWritingTask(str(row.title), text)) as WritingTaskType;
  return {
    id: str(row.id),
    module,
    title: str(row.title) || "Practice test",
    difficulty: (["easy", "medium", "hard"].includes(str(row.difficulty)) ? row.difficulty : "medium") as FullTest["difficulty"],
    test_type: (["academic", "general", "both"].includes(str(row.test_type)) ? row.test_type : "academic") as FullTest["test_type"],
    questionCount: questions.length,
    skill_tags: tags,
    timeLimitSeconds: Number(row.time_limit_seconds) > 0 ? Number(row.time_limit_seconds) : DEFAULT_LIMIT[module],
    passageTitle: module === "reading" ? str(row.title) : undefined,
    passage: module === "reading" ? text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : undefined,
    // A row with only a one-line intro falls back to the script its bundled recording was made from.
    transcript: module === "listening" ? listeningScript(content, text, str(row.id)) : undefined,
    audioUrl: realUrl(row.audio_url ?? content.audio_url),
    audioSeconds: listeningSecondsFor(str(row.id)) ?? 60,
    questions,
    taskType: module === "writing" ? (["task1_academic", "task1_general", "task2"].includes(taskType) ? taskType : "task2") : undefined,
    prompt: module === "writing" ? text : undefined,
    imageUrl: realUrl(row.image_url),
    minWords: module === "writing" ? (taskType === "task2" ? 250 : 150) : undefined,
    speaking: module === "speaking" ? speakingFromRow(text, rawQs, row.content_json) : undefined,
  };
}

/** Older seed rows have no task_type: tell Task 1 (report or letter) from Task 2 by the wording. */
function guessWritingTask(title: string, prompt: string): WritingTaskType {
  const all = `${title} ${prompt}`;
  if (!/task\s*1/i.test(title) && !/\b(chart|graph|table|diagram|maps?|process)\b.*\b(shows?|illustrates?|compares?|displays?|gives?)\b/i.test(prompt)) return "task2";
  return /write a letter|dear\b|letter to/i.test(all) ? "task1_general" : "task1_academic";
}

/**
 * A usable media URL, or null. Seed rows from the older app carry placeholders such as
 * https://your-supabase-project.supabase.co/..., which can never load on a phone.
 */
export function realUrl(v: unknown): string | null {
  const url = str(v).trim();
  if (!/^https?:\/\//i.test(url)) return null;
  if (/your-supabase-project|your-project|example\.(com|org)|placeholder|<[^>]*>|\{\{/i.test(url)) {
    console.warn("[tests] ignoring placeholder URL", url);
    return null;
  }
  return url;
}

/** Keys a Listening script may live under in content_json, best first. */
const SCRIPT_KEYS = ["transcript", "script", "audio_script", "audio_transcript", "tapescript"];

/**
 * The Listening script for a tests_bank row: content_json first, then passage_or_prompt.
 * A dialogue stored as [{speaker, text}] becomes "Speaker: text" lines (one voice per speaker).
 */
function listeningScript(content: Record<string, unknown>, text: string, id: string): string | undefined {
  for (const key of SCRIPT_KEYS) {
    const v = content[key];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (Array.isArray(v) && v.length) {
      const lines = v
        .map((t): Record<string, unknown> => (t && typeof t === "object" ? (t as Record<string, unknown>) : { text: t }))
        .map((t) => (t.speaker ? `${str(t.speaker)}: ${str(t.text ?? t.line)}` : str(t.text ?? t.line)).trim())
        .filter(Boolean);
      if (lines.length) return lines.join("\n");
    }
  }
  // A one-line intro ("You will hear a tour of...") is not a script you can answer questions from.
  const plain = text.trim();
  if (plain.split(/\s+/).length < 40) {
    // The app ships the full script (and its recording) for some rows: use that.
    const bundled = listeningScriptFor(id);
    if (bundled) return bundled;
    // A warning, not an error: in Expo Go console.error opens a red screen over the app.
    if (plain) console.warn("[tests] Listening passage_or_prompt is too short to be the script:", plain.slice(0, 80));
    return undefined;
  }
  return plain;
}

/**
 * Answers that never appear in a Listening script (so the test can't be answered from
 * what is played). Number words and digits both count. Used to log broken tests_bank rows.
 */
export function unspokenAnswers(test: FullTest): string[] {
  if (test.module !== "listening" || !test.transcript) return [];
  const hay = normalizeAnswer(test.transcript.replace(/-/g, " "));
  return test.questions
    .filter((q) => {
      const options = [q.answer, ...(q.accepted ?? [])].filter(Boolean).map((a) => normalizeAnswer(a.replace(/-/g, " ")));
      return !options.some((a) => a && hay.includes(a));
    })
    .map((q) => `${q.id}: ${q.answer}`);
}

/** A Listening test can only be played if it has a real recording URL or a script to read. */
export function listeningPlayable(test: FullTest): boolean {
  return Boolean((test.audioUrl && /^https?:\/\//i.test(test.audioUrl)) || test.transcript?.trim());
}

function speakingFromRow(text: string, rawQs: unknown[], content: unknown): FullTest["speaking"] {
  const c = (content && typeof content === "object" ? content : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => (x && typeof x === "object" ? str((x as Record<string, unknown>).question ?? (x as Record<string, unknown>).prompt) : str(x))).filter(Boolean) : []);
  const items = rawQs.map((q) => (q && typeof q === "object" ? (q as Record<string, unknown>) : { question: q }));
  const byPart = (p: number) => items.filter((q) => Number(q.part) === p).map((q) => str(q.question ?? q.prompt)).filter(Boolean);
  const untagged = items.filter((q) => q.part == null).map((q) => str(q.question ?? q.prompt)).filter(Boolean);
  const lines = text.split("\n").map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
  const cue = (c.cue_card ?? c.cueCard) as Record<string, unknown> | undefined;
  const topic = str(cue?.topic) || byPart(2)[0] || lines[0] || "Describe a person who has influenced you.";
  const points = list(cue?.points).length ? list(cue?.points) : lines.slice(1, 5).length ? lines.slice(1, 5) : ["what it is", "when it happened", "who was involved", "and explain why it matters to you"];
  const part1 = list(c.part1).length ? list(c.part1) : byPart(1).length ? byPart(1) : untagged.slice(0, 3);
  const part3 = list(c.part3).length ? list(c.part3) : byPart(3).length ? byPart(3) : untagged.slice(3);
  return {
    part1: part1.length ? part1.slice(0, 4) : ["Where do you live, and what do you like about it?", "What do you usually do in your free time?", "Do you prefer mornings or evenings? Why?"],
    cueCard: { topic, points },
    part3: part3.length ? part3.slice(0, 4) : part3ForTopic(topic),
  };
}

export async function loadFullTest(id: string): Promise<FullTest | null> {
  const sample = sampleTest(id);
  if (sample) return sample;
  const sb = getSupabase();
  if (!sb || isSampleId(id)) return null;
  const { data, error } = await sb.from("tests_bank").select("*").eq("id", id).maybeSingle();
  if (error) console.warn("[tests] load failed", error.message);
  if (!data) return null;
  const test = testFromRow(data);
  if (test.module === "listening") {
    if (!listeningPlayable(test)) console.warn(`[tests] Listening test ${test.id} has no audio_url and no script; it can't be played`);
    const missing = unspokenAnswers(test);
    if (missing.length && !test.audioUrl) console.warn(`[tests] Listening test ${test.id}: answers not in its script:`, missing.join(", "));
  }
  return test;
}

/**
 * A new order of answer choices for this attempt, so a retake can't be done from memory of
 * "it was the second one". Grading compares the option text, so it is unaffected.
 * True/False/Not Given keep their fixed order (TFNG_CHOICES); questions keep their order
 * (IELTS questions follow the recording / passage).
 */
export function shuffleOptions(test: FullTest, random: () => number = Math.random): FullTest {
  const shuffle = <T,>(list: T[]): T[] => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return { ...test, questions: test.questions.map((q) => (q.kind === "mcq" && q.options && q.options.length > 2 ? { ...q, options: shuffle(q.options) } : q)) };
}

/** Loads one test for a screen. `test` stays undefined while loading, null when missing. */
export function useFullTest(id: string | undefined) {
  const [test, setTest] = useState<FullTest | null | undefined>(() => {
    const sample = id ? sampleTest(id) : null;
    return sample ? shuffleOptions(sample) : id ? undefined : null;
  });
  // Opening a test counts as seeing it: the daily plan offers fresher tests first.
  useEffect(() => {
    if (id && test) recordSeen([testKey(id)]);
  }, [id, test != null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true;
    if (!id) {
      setTest(null);
      return;
    }
    if (sampleTest(id)) return;
    loadFullTest(id)
      .then((t) => live && setTest(t ? shuffleOptions(t) : t))
      .catch(() => live && setTest(null));
    return () => {
      live = false;
    };
  }, [id]);
  return test;
}

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

/** Lowercase, trim, drop punctuation at the ends and repeated spaces. "4.15" and "4:15" match. */
export function normalizeAnswer(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/(\d)[.:](\d)/g, "$1:$2")
    .replace(/^[\s.,;!?"()]+|[\s.,;!?"()]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isCorrect(q: TestQuestion, given: string | null | undefined): boolean {
  if (!given || !given.trim()) return false;
  const g = normalizeAnswer(given);
  const keys = [q.answer, ...(q.accepted ?? [])].map(normalizeAnswer).filter(Boolean);
  return keys.includes(g);
}

export type ReviewItem = {
  id: string;
  prompt: string;
  kind: QuestionKind;
  given: string;
  correct: string;
  isCorrect: boolean;
  skill_tag: string;
  explanation?: string;
};

export type ObjectiveResult = {
  correct: number;
  total: number;
  accuracy: number;
  band: number;
  review: ReviewItem[];
  /** Per skill tag: attempts and mistakes. */
  bySkill: Record<string, { attempts: number; mistakes: number }>;
};

// IELTS raw-score conversion (out of 40). Raw scores are scaled to 40 first.
const LISTENING_TABLE: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1]];
const READING_TABLE: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1]];

export function bandFromRaw(module: "listening" | "reading", correct: number, total: number): number {
  if (correct <= 0 || total <= 0) return 0;
  const raw40 = Math.round((correct / total) * 40);
  const table = module === "listening" ? LISTENING_TABLE : READING_TABLE;
  for (const [min, band] of table) if (raw40 >= min) return band;
  return 0;
}

export function gradeObjective(test: FullTest, answers: Record<string, string>): ObjectiveResult {
  const review: ReviewItem[] = test.questions.map((q) => {
    const given = (answers[q.id] ?? "").trim();
    return { id: q.id, prompt: q.prompt, kind: q.kind, given, correct: q.answer, isCorrect: isCorrect(q, given), skill_tag: q.skill_tag, explanation: q.explanation };
  });
  const correct = review.filter((r) => r.isCorrect).length;
  const total = review.length;
  const bySkill: ObjectiveResult["bySkill"] = {};
  for (const r of review) {
    const s = (bySkill[r.skill_tag] ??= { attempts: 0, mistakes: 0 });
    s.attempts += 1;
    if (!r.isCorrect) s.mistakes += 1;
  }
  const module = test.module === "listening" ? "listening" : "reading";
  return { correct, total, accuracy: total ? Math.round((correct / total) * 100) : 0, band: bandFromRaw(module, correct, total), review, bySkill };
}

// ---------------------------------------------------------------------------
// Writing anti-gaming pre-check (runs on the phone before any AI call)
// ---------------------------------------------------------------------------

export function countWords(text: string): number {
  return (text.trim().match(/[A-Za-z0-9’'-]+/g) ?? []).length;
}

/**
 * Under 15 unique words, or text that isn't real English sentences, scores 0.0 without the AI.
 * Gibberish signs: few real-looking words, one word repeated over and over, or no sentences.
 */
export function writingPrecheck(text: string): { ok: true } | { ok: false; reason: "too_few_unique_words" | "gibberish"; message: string } {
  const words = (text.toLowerCase().match(/[a-z’'-]+/g) ?? []).map((w) => w.replace(/^['-]+|['-]+$/g, "")).filter(Boolean);
  const unique = new Set(words);
  if (unique.size < 15) {
    return { ok: false, reason: "too_few_unique_words", message: "Your answer has fewer than 15 different words, so it can't be scored. Write full sentences that answer the task." };
  }
  const wordLike = words.filter((w) => w.length <= 20 && /[aeiouy]/.test(w) && !/(.)\1\1/.test(w) && !/[bcdfghjklmnpqrstvwxz]{5,}/.test(w));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const top = Math.max(...counts.values());
  const common = ["the", "a", "an", "and", "is", "are", "to", "of", "in", "that", "it", "for", "this", "i", "people", "be", "on", "with", "as", "can", "not"];
  const commonHits = words.filter((w) => common.includes(w)).length;
  if (wordLike.length / words.length < 0.7 || top / words.length > 0.35 || commonHits / words.length < 0.08) {
    return { ok: false, reason: "gibberish", message: "This doesn't read as real English sentences, so it scored 0.0. Write your own answer to the task in full sentences." };
  }
  return { ok: true };
}
