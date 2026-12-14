// evaluate-writing: grades an IELTS Writing Task 1 or Task 2 answer.
//
// POST { task_type, prompt_text?, essay, mode?, test_id?, time_spent_seconds? }
//   task_type: "task1_academic" | "task1_general" | "task2"
//   mode:      "practice" (default, needs trial/Pro) | "diagnostic" (Quick Band Check) | "mock_exam"
//   test_id:   tests_bank row; when given, its prompt (and chart image) is used instead of prompt_text.
//
// Flow: verify JWT -> plan check -> hard anti-gaming pre-check (0.0 without calling Gemini)
//       -> Gemini grades 4 criteria -> backend computes overall band (official rounding)
//       -> saves user_attempts, mistake_vault, weakness_tracker -> returns the report.
// All feedback is plain English. There is no Urdu/Hindi mode.

import { clampCriterion, officialBand } from "../_shared/band.ts";
import { requireActivePlan, requireDiagnosticAllowance } from "../_shared/entitlement.ts";
import { bytesToBase64, geminiJson, type GeminiPart } from "../_shared/gemini.ts";
import { HttpError, json, readJson, serve } from "../_shared/http.ts";
import { bumpWeakness, cleanVaultItems, saveVaultItems } from "../_shared/learning.ts";
import { adminClient, requireUser } from "../_shared/supabase.ts";
import { checkWritingAttempt, countWords, normalizeForMatch } from "../_shared/text.ts";

type TaskType = "task1_academic" | "task1_general" | "task2";
type Mode = "practice" | "diagnostic" | "mock_exam";

type Body = {
  task_type?: TaskType;
  prompt_text?: string;
  essay?: string;
  mode?: Mode;
  test_id?: string;
  time_spent_seconds?: number;
};

const CRITERIA = ["task_response", "coherence_cohesion", "lexical_resource", "grammar_accuracy"] as const;
type Criterion = (typeof CRITERIA)[number];

const WEAKNESS_TAGS = [
  "writing_task_response",
  "writing_overview_missing",
  "writing_paragraphing",
  "writing_cohesion",
  "writing_vocabulary_precision",
  "writing_spelling",
  "writing_subject_verb_agreement",
  "writing_tense_errors",
  "writing_articles_prepositions",
  "writing_complex_sentences",
];

const MIN_WORDS: Record<TaskType, number> = { task1_academic: 150, task1_general: 150, task2: 250 };
const TASK_LABEL: Record<TaskType, string> = {
  task1_academic: "Task 1 Academic (report on a chart, graph, table, map or process)",
  task1_general: "Task 1 General Training (letter)",
  task2: "Task 2 (essay)",
};

const SYSTEM_PROMPT = `You are a strict, certified Senior IELTS Writing Examiner. Grade the student's answer against the official IELTS Writing Band Descriptors and return ONLY valid JSON.

STRICT GRADING RULES
1. NEVER inflate scores. Grade like a real British Council / IDP examiner. Be direct, not robotic or overly polite.
2. Score each criterion independently from 1.0 to 9.0 in 0.5 steps:
   - task_response: Task Achievement for Task 1, Task Response for Task 2. Every part of the prompt answered, clear position, ideas supported. Task 1 Academic needs a clear overview and accurate grouping of data. Task 1 General needs every bullet covered with the right tone.
   - coherence_cohesion: logical paragraphing (one central idea per paragraph), natural linking. Penalise mechanical overuse of "Firstly, Secondly, Moreover".
   - lexical_resource: precision, collocation, spelling. A rare word used wrongly scores lower than a simple word used accurately.
   - grammar_accuracy: range of simple and complex structures and how often errors occur.
3. Word count: if Task 1 is under 150 words or Task 2 under 250 words, lower task_response by 0.5 to 1.0 depending on how short it is.
4. Do NOT calculate an overall band. The backend does that.
5. Set is_genuine_attempt to false only if the text is not a real attempt at this task in English: random words, gibberish, text copied from the prompt, or content unrelated to the prompt. Otherwise true.

CALIBRATION ANCHORS
- 5.5: answers the prompt partially; ideas repetitive or under-developed; frequent errors that sometimes slow reading; mostly simple sentences.
- 6.0: answers all parts but some points are thin; clear message; linking feels mechanical; errors in most complex sentences.
- 6.5: competent and clear; attempts complex sentences and better vocabulary; regular slips in articles, tenses or agreement.
- 7.0: every part clearly addressed; well-organised paragraphs; natural collocations; frequent error-free complex sentences.
- 7.5+: consistently controlled, precise vocabulary, rare non-systematic errors.

LANGUAGE
Write all feedback in simple, plain English that a Band 5.5 student understands. English only.

INLINE REWRITES
Pick the 3 to 6 weakest sentences from the student's answer. Copy each "original_sentence" EXACTLY, character for character, from the answer. Give a Band 8.0 version that keeps the student's idea, and a short examiner reason.

VAULT ITEMS
Give 3 to 8 short, reusable lessons for the student's personal flashcard vault: the exact faulty phrase, the corrected phrase, a one-line explanation, and item_type (grammar | vocabulary | coherence | task_response). Prefer patterns the student will reuse in future essays.

TOP WEAKNESS TAG: choose exactly one of: ${WEAKNESS_TAGS.join(", ")}.

OUTPUT: raw JSON only, exactly this shape:
{
  "is_genuine_attempt": true,
  "criteria_scores": { "task_response": 6.0, "coherence_cohesion": 6.0, "lexical_resource": 5.5, "grammar_accuracy": 5.5 },
  "criteria_feedback": { "task_response": "1-2 sentences", "coherence_cohesion": "1-2 sentences", "lexical_resource": "1-2 sentences", "grammar_accuracy": "1-2 sentences" },
  "line_by_line_errors": [ { "original_segment": "exact phrase from the answer", "corrected_segment": "fix", "error_category": "Grammar | Vocabulary | Coherence | Task Response", "explanation": "short reason" } ],
  "inline_rewrites": [ { "original_sentence": "exact sentence from the answer", "band8_sentence": "Band 8.0 version", "reason": "short examiner reason" } ],
  "vault_items": [ { "item_type": "grammar", "original_text": "people relies on", "corrected_text": "people rely on", "explanation": "Plural subject takes a plural verb." } ],
  "top_weakness_tag": "writing_subject_verb_agreement",
  "actionable_next_step": "One concrete rule to fix in the next essay.",
  "band_8_rewrite": "A clean Band 8.0 version of the whole answer that keeps the student's own ideas and structure."
}`;

type ModelResult = {
  is_genuine_attempt?: boolean;
  criteria_scores?: Partial<Record<Criterion, number>>;
  criteria_feedback?: Partial<Record<Criterion, string>>;
  line_by_line_errors?: unknown[];
  inline_rewrites?: { original_sentence?: string; band8_sentence?: string; reason?: string }[];
  vault_items?: unknown[];
  top_weakness_tag?: string;
  actionable_next_step?: string;
  band_8_rewrite?: string;
};

const MAX_ESSAY_CHARS = 8000;

async function loadTest(testId: string) {
  const { data, error } = await adminClient()
    .from("tests_bank")
    .select("id, module, task_type, passage_or_prompt, image_url")
    .eq("id", testId)
    .maybeSingle();
  if (error || !data) throw new HttpError(404, "test_not_found", "That writing task no longer exists.");
  if (data.module !== "writing") throw new HttpError(400, "wrong_module", "That task is not a Writing task.");
  return data as { id: string; task_type: string | null; passage_or_prompt: string | null; image_url: string | null };
}

/** Fetches a Task 1 chart so the examiner can check the data. Skipped silently if it fails. */
async function imagePart(url: string | null): Promise<GeminiPart | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/png";
    if (!type.startsWith("image/")) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > 6 * 1024 * 1024) return null;
    return { inline_data: { mime_type: type.split(";")[0], data: bytesToBase64(bytes) } };
  } catch {
    return null;
  }
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<Body>(req);

  const mode: Mode = body.mode === "diagnostic" || body.mode === "mock_exam" ? body.mode : "practice";
  const essay = String(body.essay ?? "").replace(/\r\n/g, "\n").trim();
  if (!essay) throw new HttpError(400, "empty_essay", "Write your answer before submitting.");
  if (essay.length > MAX_ESSAY_CHARS) throw new HttpError(413, "essay_too_long", "That answer is too long to score.");

  if (mode === "diagnostic") await requireDiagnosticAllowance(user.id, "writing");
  else await requireActivePlan(user);

  let taskType: TaskType = body.task_type && body.task_type in MIN_WORDS ? body.task_type : "task2";
  let promptText = String(body.prompt_text ?? "").trim();
  let chartUrl: string | null = null;
  let testId: string | null = null;
  if (body.test_id) {
    const test = await loadTest(body.test_id);
    testId = test.id;
    promptText = test.passage_or_prompt ?? promptText;
    chartUrl = test.image_url;
    if (test.task_type && test.task_type in MIN_WORDS) taskType = test.task_type as TaskType;
  }
  if (!promptText) throw new HttpError(400, "missing_prompt", "The task prompt is missing.");

  const wordCount = countWords(essay);
  const db = adminClient();
  const baseRow = {
    user_id: user.id,
    module: "writing",
    mode,
    task_type: taskType,
    test_id: testId,
    user_input_text: essay,
    word_count: wordCount,
    time_spent_seconds: Math.max(0, Math.min(24 * 3600, Math.round(Number(body.time_spent_seconds) || 0))),
  };

  // 1. Hard anti-gaming gate: no AI call, band 0.0.
  const gate = checkWritingAttempt(essay, promptText);
  if (!gate.ok) {
    const zero = Object.fromEntries(CRITERIA.map((c) => [c, 0]));
    const feedback = {
      invalid_reason: gate.reason,
      message: "This answer can't be scored. Write real sentences that respond to the task, in your own words.",
    };
    const { data: attempt } = await db
      .from("user_attempts")
      .insert({ ...baseRow, overall_band: 0, is_valid_attempt: false, criteria_scores_json: zero, ai_feedback_json: feedback })
      .select("id")
      .single();
    return json({
      attempt_id: attempt?.id ?? null,
      is_valid_attempt: false,
      invalid_reason: gate.reason,
      overall_band: 0.0,
      criteria_scores: zero,
      word_count: wordCount,
      message: feedback.message,
      inline_rewrites: [],
      vault_items: [],
    });
  }

  // 2. Examiner grading.
  const parts: GeminiPart[] = [
    {
      text: [
        `TASK TYPE: ${TASK_LABEL[taskType]}`,
        `MINIMUM WORDS: ${MIN_WORDS[taskType]}`,
        `STUDENT WORD COUNT: ${wordCount}`,
        `PROMPT:\n${promptText}`,
        chartUrl ? "The task's chart/diagram is attached as an image." : "",
        `STUDENT ANSWER:\n${essay}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
  ];
  const chart = await imagePart(chartUrl);
  if (chart) parts.push(chart);

  const result = await geminiJson<ModelResult>({ system: SYSTEM_PROMPT, parts, temperature: 0.2, thinking: "low", timeoutMs: 45_000, deadlineMs: 80_000 });

  if (result.is_genuine_attempt === false) {
    const zero = Object.fromEntries(CRITERIA.map((c) => [c, 0]));
    const message = "This answer doesn't respond to the task in English, so it can't be scored.";
    const { data: attempt } = await db
      .from("user_attempts")
      .insert({ ...baseRow, overall_band: 0, is_valid_attempt: false, criteria_scores_json: zero, ai_feedback_json: { invalid_reason: "not_genuine", message } })
      .select("id")
      .single();
    return json({ attempt_id: attempt?.id ?? null, is_valid_attempt: false, invalid_reason: "not_genuine", overall_band: 0.0, criteria_scores: zero, word_count: wordCount, message, inline_rewrites: [], vault_items: [] });
  }

  const criteriaScores = Object.fromEntries(CRITERIA.map((c) => [c, clampCriterion(result.criteria_scores?.[c])])) as Record<Criterion, number>;
  const overall = officialBand(CRITERIA.map((c) => criteriaScores[c]));

  // Keep only rewrites whose sentence really is in the essay, so the app can highlight it inline.
  const essayNorm = normalizeForMatch(essay);
  const inlineRewrites = (Array.isArray(result.inline_rewrites) ? result.inline_rewrites : [])
    .filter((r) => r?.original_sentence && r?.band8_sentence && essayNorm.includes(normalizeForMatch(r.original_sentence)))
    .slice(0, 6)
    .map((r) => {
      // Return the sentence exactly as the student typed it (model may have changed quotes/spacing).
      const exact = findExact(essay, r.original_sentence!) ?? r.original_sentence!;
      return { original_sentence: exact, band8_sentence: r.band8_sentence!, reason: r.reason ?? "" };
    });

  const topTag = WEAKNESS_TAGS.includes(String(result.top_weakness_tag)) ? String(result.top_weakness_tag) : null;
  const feedback = {
    criteria_feedback: result.criteria_feedback ?? {},
    line_by_line_errors: Array.isArray(result.line_by_line_errors) ? result.line_by_line_errors.slice(0, 20) : [],
    inline_rewrites: inlineRewrites,
    actionable_next_step: result.actionable_next_step ?? "",
    band_8_rewrite: result.band_8_rewrite ?? "",
    word_count_below_minimum: wordCount < MIN_WORDS[taskType],
  };

  const { data: attempt, error: attemptError } = await db
    .from("user_attempts")
    .insert({
      ...baseRow,
      overall_band: overall,
      is_valid_attempt: true,
      criteria_scores_json: criteriaScores,
      ai_feedback_json: feedback,
      top_weakness_tag: topTag,
    })
    .select("id")
    .single();
  if (attemptError) console.error("[writing] could not save attempt", attemptError.message);

  const vaultItems = await saveVaultItems(user.id, "writing", attempt?.id ?? null, cleanVaultItems(result.vault_items));
  await bumpWeakness(user.id, "writing", topTag);

  return json({
    attempt_id: attempt?.id ?? null,
    is_valid_attempt: true,
    overall_band: overall,
    criteria_scores: criteriaScores,
    word_count: wordCount,
    top_weakness_tag: topTag,
    ...feedback,
    vault_items: vaultItems,
  });
});

/** Finds `needle` in `haystack` ignoring whitespace/quote differences and returns the original slice. */
function findExact(haystack: string, needle: string): string | null {
  const words = needle.trim().split(/\s+/).map((w) => w.replace(/[‘’“”'"]/g, "."));
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, (ch) => (ch === "." ? "." : `\\${ch}`)));
  try {
    const match = haystack.match(new RegExp(escaped.join("\\s+"), "i"));
    return match ? match[0] : null;
  } catch {
    return null;
  }
}
