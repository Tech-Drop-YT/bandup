/**
 * Typed calls to the BandUp Edge Functions (supabase/functions). Every call sends the
 * signed-in user's JWT automatically. Errors come back as BackendError with the
 * function's `code` (e.g. "plan_required", "diagnostic_limit", "no_speaking_credits").
 */
import { FunctionsHttpError } from "@supabase/supabase-js";
import { requireSupabase } from "@/lib/supabase";

export class BackendError extends Error {
  constructor(
    public code: string,
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Default client wait for an Edge Function. AI calls pass their own, longer waits below. */
export const FUNCTION_TIMEOUT_MS = 20_000;

/**
 * Client waits per AI call. Each is a little longer than the function's own Gemini deadline
 * (supabase/functions/_shared/gemini.ts), so the server answers with a clear error first.
 */
export const AI_TIMEOUTS = {
  speakingFull: 130_000,
  part3: 45_000,
  writing: 95_000,
  drillsGenerate: 30_000,
  coach: 32_000,
  checkSpeech: 28_000,
} as const;

/** Expected failures (busy AI, timeouts, no network) the app already explains on screen. */
const QUIET_CODES = new Set(["timeout", "network", "ai_busy", "ai_timeout", "ai_empty", "ai_bad_json", "ai_error", "ai_model_missing", "plan_required", "no_speaking_credits", "diagnostic_limit"]);

/**
 * Logs a failed call. Uses console.warn, never console.error: in Expo Go console.error opens
 * a full-screen red overlay on top of the friendly message the screen already shows.
 */
export function logBackendIssue(message: string, ...rest: unknown[]) {
  console.warn(message, ...rest);
}

/** Rejects with BackendError("timeout") when `promise` takes longer than `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new BackendError("timeout", `${label} took too long. Check your connection and try again.`, 408)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function call<T>(name: string, body: Record<string, unknown>, timeoutMs = FUNCTION_TIMEOUT_MS): Promise<T> {
  const sb = requireSupabase();
  const label = `${name}${body.action ? `/${String(body.action)}` : ""}`;
  const started = Date.now();
  try {
    const { data, error } = await withTimeout(sb.functions.invoke<T>(name, { body }), timeoutMs, "The AI examiner");
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const res = error.context as Response;
        const payload = await res.json().catch(() => null);
        const code: string = payload?.error?.code ?? "http_error";
        const log = QUIET_CODES.has(code) ? console.log : logBackendIssue;
        log(`[backend] ${label} failed: HTTP ${res.status}`, code, payload?.error?.message ?? error.message);
        throw new BackendError(code, payload?.error?.message ?? "Something went wrong. Please try again.", res.status);
      }
      console.log(`[backend] ${label} failed: network`, error.message);
      throw new BackendError("network", "Can't reach the server. Check your connection and try again.");
    }
    console.log(`[backend] ${label} ok in ${Date.now() - started} ms`);
    return data as T;
  } catch (e) {
    if (e instanceof BackendError) {
      // The request is not aborted: the function may still finish and save the attempt,
      // which recoverAttempt() in attempts.ts then picks up.
      if (e.code === "timeout") console.log(`[backend] ${label} timed out after ${timeoutMs} ms`);
      throw e;
    }
    logBackendIssue(`[backend] ${label} threw`, e);
    throw new BackendError("network", "Can't reach the server. Check your connection and try again.");
  }
}

export type WritingTaskType = "task1_academic" | "task1_general" | "task2";
export type WritingCriteria = { task_response: number; coherence_cohesion: number; lexical_resource: number; grammar_accuracy: number };
export type SpeakingCriteria = { fluency_coherence: number; lexical_resource: number; grammar_accuracy: number; pronunciation: number };
export type VaultItem = { id: string; item_type: string; original_text: string; corrected_text: string; explanation: string | null; skill_tag: string | null; due_date: string };

export type WritingReport = {
  attempt_id: string | null;
  is_valid_attempt: boolean;
  invalid_reason?: string;
  message?: string;
  overall_band: number;
  criteria_scores: WritingCriteria;
  word_count: number;
  top_weakness_tag?: string | null;
  criteria_feedback?: Partial<Record<keyof WritingCriteria, string>>;
  line_by_line_errors?: { original_segment: string; corrected_segment: string; error_category: string; explanation: string }[];
  inline_rewrites: { original_sentence: string; band8_sentence: string; reason: string }[];
  actionable_next_step?: string;
  band_8_rewrite?: string;
  word_count_below_minimum?: boolean;
  vault_items: VaultItem[];
};

export function evaluateWriting(input: {
  task_type: WritingTaskType;
  essay: string;
  prompt_text?: string;
  test_id?: string;
  mode?: "practice" | "diagnostic" | "mock_exam";
  time_spent_seconds?: number;
}): Promise<WritingReport> {
  return call("evaluate-writing", input, AI_TIMEOUTS.writing);
}

export type SpeakingAnswer = {
  part: 1 | 2 | 3;
  question: string;
  /** Path inside the private speaking-recordings bucket: `${userId}/${session}/part2.m4a`. */
  audio_path?: string;
  audio_base64?: string;
  mime_type?: string;
  duration_seconds?: number;
};

export type SpeakingReport = {
  attempt_id: string | null;
  is_valid_attempt: boolean;
  invalid_reason?: string;
  message?: string;
  overall_band: number;
  criteria_scores: SpeakingCriteria;
  top_weakness_tag?: string | null;
  criteria_feedback?: Partial<Record<keyof SpeakingCriteria, string>>;
  memorised_or_off_topic?: boolean;
  filler_word_analysis?: { count: number; words_detected: string[]; per_word: Record<string, number> };
  words_per_minute?: number | null;
  long_pauses?: number;
  pronunciation_score?: number | null;
  grammar_and_vocab_fixes?: { spoken_phrase: string; natural_upgrade: string; reason: string }[];
  pronunciation_drill_words?: { word: string; phonetic_tip: string }[];
  actionable_next_step?: string;
  band_8_sample_answer?: string;
  part_transcripts: { part: number; question: string; transcript: string; word_count: number; duration_seconds?: number | null }[];
  vault_items: VaultItem[];
};

export function evaluateSpeaking(input: {
  mode: "diagnostic" | "practice" | "full_exam";
  responses: SpeakingAnswer[];
  test_id?: string;
  time_spent_seconds?: number;
}): Promise<SpeakingReport> {
  return call("evaluate-speaking", { action: "evaluate", ...input }, input.mode === "full_exam" ? AI_TIMEOUTS.speakingFull : AI_TIMEOUTS.part3);
}

/** Full Speaking test: Part 3 questions built from what the student said in Part 2. */
export function getPart3Questions(cueCard: string, part2: SpeakingAnswer): Promise<{ part2_transcript: string; part2_word_count: number; questions: string[] }> {
  return call("evaluate-speaking", { action: "part3_questions", cue_card: cueCard, part2 }, AI_TIMEOUTS.part3);
}

/** Permanently deletes the account, its files and data (Google Play requirement). */
export function deleteAccount(): Promise<{ deleted: boolean }> {
  return call("delete-account", { confirm: "DELETE" });
}

// ---------------------------------------------------------------------------
// Fix-it drills (supabase/functions/drills)
// ---------------------------------------------------------------------------
export type DrillPair = { wrong: string; right: string; explanation: string };
export type DrillQuestion = { question: string; options: string[]; answer: string; explanation: string };

/** Fresh practice items on the same rule as the student's mistakes. */
export function generateDrills(input: {
  module: "listening" | "reading" | "writing" | "speaking";
  skill_tag?: string | null;
  examples: { original_text: string; corrected_text: string; explanation?: string | null }[];
  count?: number;
}): Promise<{ rule: string; pairs: DrillPair[]; questions: DrillQuestion[] }> {
  return call("drills", { action: "generate", ...input }, AI_TIMEOUTS.drillsGenerate);
}

export type CoachResponse = {
  concept: string;
  category: import("@/lib/drills/types").CoachCategory | null;
  teach: import("@/lib/drills/types").CoachTeach | null;
  reteach: import("@/lib/drills/types").CoachTeach | null;
  items: import("@/lib/drills/types").CoachItem[];
};

/**
 * Coach lesson: a short lesson on the rule behind the student's mistakes, a second way to
 * explain it, and fresh practice items in new scenarios. `avoid` lists sentences already seen.
 */
export function coachLesson(input: {
  module: "listening" | "reading" | "writing" | "speaking";
  skill_tag?: string | null;
  concept_hint?: string;
  examples: { original_text: string; corrected_text: string; explanation?: string | null }[];
  pronunciation_words?: { word: string; phonetic_tip: string }[];
  avoid?: string[];
  count?: number;
  items_only?: boolean;
}): Promise<CoachResponse> {
  return call("drills", { action: "coach", ...input }, AI_TIMEOUTS.coach);
}

export type SpeechCheck = { transcript: string; score: number; matched: number; total: number; missed: string[]; tip: string };

/** Transcribes a short "Say it again" recording and scores how many target words were said. */
export function checkSpeech(input: { sentence: string; audio_base64: string; mime_type?: string }): Promise<SpeechCheck> {
  return call("drills", { action: "check_speech", ...input }, AI_TIMEOUTS.checkSpeech);
}
