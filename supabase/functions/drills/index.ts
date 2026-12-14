// drills: AI help for Fix-it drills (short lessons built from the student's own mistakes).
//
// POST { action: "generate", module, skill_tag?, examples: [{ original_text, corrected_text, explanation? }], count? }
//   -> { rule, pairs: [{ wrong, right, explanation }], questions: [{ question, options, answer, explanation }] }
//   Fresh sentences that break and fix the SAME rule as the student's mistakes, so the lesson
//   teaches the rule instead of one memorised fix. Writing/Speaking get `pairs`; Reading/Listening
//   get `questions` in the same question type. The app turns both into exercises.
//
// POST { action: "check_speech", sentence, audio_base64, mime_type? }
//   -> { transcript, score, matched, total, missed: string[], tip }
//   Gemini only transcribes and gives a tip; the match score is computed here from the words.
//
// Needs a live trial/Pro plan. Rate limited per user per day (drill_ai_usage).

import { requireActivePlan } from "../_shared/entitlement.ts";
import { geminiJson } from "../_shared/gemini.ts";
import { HttpError, json, readJson, serve } from "../_shared/http.ts";
import { adminClient, requireUser } from "../_shared/supabase.ts";

type Module = "listening" | "reading" | "writing" | "speaking";
type Example = { original_text?: string; corrected_text?: string; explanation?: string | null };
type Body = {
  action?: "generate" | "check_speech";
  module?: Module;
  skill_tag?: string | null;
  examples?: Example[];
  count?: number;
  sentence?: string;
  audio_base64?: string;
  mime_type?: string;
};

const MODULES: Module[] = ["listening", "reading", "writing", "speaking"];
const LIMITS = { generate: 30, check_speech: 150 } as const;
const MAX_AUDIO_BYTES = 1_500_000;

async function useAllowance(userId: string, kind: keyof typeof LIMITS) {
  const db = adminClient();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error } = await db.from("drill_ai_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind).gte("created_at", since);
  if (error) {
    // Table missing (migration 8 not run yet): don't block the lesson, just log.
    console.warn("[drills] usage check failed", error.message);
    return;
  }
  if ((count ?? 0) >= LIMITS[kind]) {
    throw new HttpError(429, "drill_limit", "You've reached today's AI drill limit. Lessons from your own mistakes still work.");
  }
  await db.from("drill_ai_usage").insert({ user_id: userId, kind });
}

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

// ---------------------------------------------------------------------------
// generate
// ---------------------------------------------------------------------------
const GENERATE_SYSTEM = `You write short practice exercises for an IELTS preparation app. Students are aiming for Band 6.0 to 8.0. Return ONLY valid JSON.

You get one skill tag and a few real mistakes the student made. Work out the ONE rule or habit behind those mistakes, then write NEW practice items that test exactly that rule.

RULES
- Never copy the student's sentences. Write new ones on typical IELTS topics: education, work, technology, environment, health, cities, travel, family, media.
- Plain, natural British or international English. No slang. No names of real people.
- "rule": one short sentence (max 18 words) a Band 5.5 student understands, e.g. "Use a plural verb after plural subjects like 'people' or 'students'."
- Each explanation: max 20 words, says why the right version is right.

FOR WRITING OR SPEAKING return "pairs": each { "wrong": a sentence with exactly ONE mistake of this kind, "right": the same sentence fixed with the smallest change, "explanation" }.
- 6 to 14 words per sentence. Change only 1 to 3 words between wrong and right, so the mistake is easy to spot.
- For speaking fluency or filler habits, "wrong" may contain fillers (um, like, you know) and "right" is the same idea said cleanly.
- Leave "questions" empty.

FOR READING OR LISTENING return "questions": each { "question", "options" (2 to 4 strings), "answer" (exactly one of the options), "explanation" }.
- Same question type as the tag. For True/False/Not Given or Yes/No/Not Given, put a 1-2 sentence mini passage in the question, then the statement after "Statement:", options exactly TRUE, FALSE, NOT GIVEN (or YES, NO, NOT GIVEN).
- For gap fill, spelling, numbers or detail tags: a 1-2 sentence context with a gap "____" and options that differ only in the tricky detail.
- Leave "pairs" empty.

JSON shape: { "rule": string, "pairs": [...], "questions": [...] }`;

type GenOut = { rule?: string; pairs?: unknown[]; questions?: unknown[] };

async function generate(body: Body) {
  const module = MODULES.includes(body.module as Module) ? (body.module as Module) : "writing";
  const tag = clip(body.skill_tag, 80) || null;
  const examples = (Array.isArray(body.examples) ? body.examples : [])
    .slice(0, 5)
    .map((e) => ({ original: clip(e.original_text, 300), corrected: clip(e.corrected_text, 300), explanation: clip(e.explanation, 200) }))
    .filter((e) => e.original || e.corrected);
  const count = Math.min(Math.max(Number(body.count) || 5, 2), 8);
  const objective = module === "reading" || module === "listening";

  const prompt = [
    `Module: ${module}`,
    `Skill tag: ${tag ?? "general accuracy"}`,
    `Write ${count} ${objective ? "questions" : "pairs"}.`,
    examples.length ? `The student's real mistakes:\n${examples.map((e, i) => `${i + 1}. Wrong: ${e.original}\n   Right: ${e.corrected}${e.explanation ? `\n   Note: ${e.explanation}` : ""}`).join("\n")}` : "No examples: use the most common mistakes for this tag.",
  ].join("\n\n");

  const out = await geminiJson<GenOut>({ system: GENERATE_SYSTEM, parts: [{ text: prompt }], temperature: 0.7, thinking: "minimal", timeoutMs: 14_000, deadlineMs: 24_000, maxOutputTokens: 4096 });

  const pairs = (Array.isArray(out.pairs) ? out.pairs : [])
    .map((p) => p as Record<string, unknown>)
    .map((p) => ({ wrong: clip(p.wrong, 240), right: clip(p.right, 240), explanation: clip(p.explanation, 220) }))
    .filter((p) => p.wrong && p.right && p.wrong.toLowerCase() !== p.right.toLowerCase() && words(p.right) <= 30)
    .slice(0, count);

  const questions = (Array.isArray(out.questions) ? out.questions : [])
    .map((q) => q as Record<string, unknown>)
    .map((q) => {
      const options = (Array.isArray(q.options) ? q.options : []).map((o) => clip(o, 120)).filter(Boolean).slice(0, 4);
      return { question: clip(q.question, 600), options, answer: clip(q.answer, 120), explanation: clip(q.explanation, 220) };
    })
    .filter((q) => q.question && q.options.length >= 2 && q.options.some((o) => o.toLowerCase() === q.answer.toLowerCase()))
    .map((q) => ({ ...q, answer: q.options.find((o) => o.toLowerCase() === q.answer.toLowerCase())! }))
    .slice(0, count);

  return { rule: clip(out.rule, 160), pairs: objective ? [] : pairs, questions: objective ? questions : [] };
}

// ---------------------------------------------------------------------------
// check_speech
// ---------------------------------------------------------------------------
const SPEECH_SYSTEM = `You transcribe a short English recording from an IELTS student who was asked to read one sentence aloud. Return ONLY valid JSON.
- "transcript": exactly what was said, word for word, including fillers and repeated words. Do not correct grammar. Empty string if nothing was said.
- "tip": one short, friendly sentence (max 16 words) on the clearest pronunciation or fluency point to improve, or praise if it was clear. Never judge the accent itself.
JSON shape: { "transcript": string, "tip": string }`;

function normWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ""))
    .filter(Boolean);
}

/** Target words matched in order (longest common subsequence) and the ones missed. */
function matchWords(target: string, said: string) {
  const a = normWords(target);
  const b = normWords(said);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const missed: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) {
      i++;
      j++;
    } else if (j < b.length && dp[i][j + 1] >= dp[i + 1][j]) j++;
    else {
      missed.push(a[i]);
      i++;
    }
  }
  return { matched: dp[0][0], total: a.length, missed };
}

async function checkSpeech(body: Body) {
  const sentence = clip(body.sentence, 400);
  if (!sentence) throw new HttpError(400, "missing_sentence", "The sentence to say is missing.");
  const clean = String(body.audio_base64 ?? "").replace(/^data:[^,]+,/, "");
  if (!clean) throw new HttpError(400, "missing_audio", "A recording is missing.");
  if (clean.length * 0.75 > MAX_AUDIO_BYTES) throw new HttpError(413, "audio_too_large", "Keep the recording under 20 seconds.");
  const mime = /^audio\/[a-z0-9.+-]+$/i.test(body.mime_type ?? "") ? body.mime_type! : "audio/mp4";

  const out = await geminiJson<{ transcript?: string; tip?: string }>({
    system: SPEECH_SYSTEM,
    parts: [{ text: `The sentence the student was asked to say: "${sentence}"` }, { inline_data: { mime_type: mime, data: clean } }],
    temperature: 0,
    thinking: "minimal",
    timeoutMs: 14_000,
    deadlineMs: 22_000,
    maxOutputTokens: 512,
  });
  const transcript = clip(out.transcript, 600);
  const m = matchWords(sentence, transcript);
  const score = m.total ? Math.round((m.matched / m.total) * 100) : 0;
  return { transcript, score, matched: m.matched, total: m.total, missed: m.missed.slice(0, 8), tip: clip(out.tip, 160) };
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<Body>(req);
  await requireActivePlan(user);
  if (body.action === "check_speech") {
    await useAllowance(user.id, "check_speech");
    return json(await checkSpeech(body));
  }
  if (body.action === "generate" || !body.action) {
    await useAllowance(user.id, "generate");
    return json(await generate(body));
  }
  throw new HttpError(400, "bad_action", "Unknown action.");
});
