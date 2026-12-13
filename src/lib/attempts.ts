/**
 * Saving practice results: Listening/Reading (scored on the phone), Writing and Speaking
 * (scored by the evaluate-writing / evaluate-speaking Edge Functions), and the Full Mock.
 * Every call keeps a copy in useReportStore so the report opens even when saving fails
 * (no .env, offline, or no trial/Pro while the paywall is paused).
 */
import { getSupabase } from "@/lib/supabase";
import { BackendError, evaluateSpeaking, evaluateWriting, type SpeakingAnswer, type SpeakingReport, type WritingReport } from "@/lib/backend";
import { writingPrecheck, countWords, type ObjectiveResult } from "@/lib/tests";
import { isSampleId, type FullTest } from "@/content/practiceTests";
import { useAuthStore } from "@/store/useAuthStore";
import { localId, useReportStore, type MockSection, type Report } from "@/store/useReportStore";

export type AttemptMode = "practice" | "mock_exam";

function dbTestId(test: FullTest): string | null {
  return isSampleId(test.id) ? null : test.id;
}

/** Saves a graded Listening/Reading attempt, updates weakness_tracker and the Mistake Vault. Returns the report id. */
export async function saveObjectiveAttempt(test: FullTest, result: ObjectiveResult, timeSpent: number, mode: AttemptMode = "practice"): Promise<string> {
  const module = test.module === "listening" ? "listening" : "reading";
  let id: string | null = null;
  const sb = getSupabase();
  const userId = useAuthStore.getState().user?.id;
  if (sb && userId) {
    try {
      const { data, error } = await sb
        .from("user_attempts")
        .insert({
          user_id: userId,
          module,
          mode,
          test_id: dbTestId(test),
          overall_band: result.band,
          is_valid_attempt: result.correct > 0,
          criteria_scores_json: { correct: result.correct, total: result.total, accuracy: result.accuracy },
          ai_feedback_json: { title: test.title, review: result.review },
          time_spent_seconds: Math.round(timeSpent),
        })
        .select("id")
        .single();
      if (error) console.warn("[attempts] save failed", error.message);
      id = data?.id ?? null;

      await Promise.all(
        Object.entries(result.bySkill).map(([tag, s]) =>
          sb.rpc("bump_weakness", { p_user: userId, p_module: module, p_skill_tag: tag, p_attempts: s.attempts, p_mistakes: s.mistakes }).then(({ error: e }) => {
            if (e) console.warn("[attempts] weakness", e.message);
          }),
        ),
      );

      const mistakes = result.review
        .filter((r) => !r.isCorrect)
        .map((r) => ({
          original_text: r.given ? `${r.prompt}\nYour answer: ${r.given}` : `${r.prompt}\nYour answer: (blank)`,
          corrected_text: r.correct,
          explanation: r.explanation ?? `${module === "reading" ? "Find the line in the passage" : "Listen for the exact words"} that matches this question. The answer is "${r.correct}".`,
          skill_tag: r.skill_tag,
        }));
      if (mistakes.length) {
        const { error: e } = await sb.rpc("add_practice_mistakes", { p_attempt: id, p_module: module, p_items: mistakes });
        if (e) console.warn("[attempts] vault", e.message);
      }
    } catch (e) {
      console.warn("[attempts] save failed", e);
    }
  }
  const reportId = id ?? localId(module);
  useReportStore.getState().put(reportId, {
    kind: "objective",
    module,
    title: test.title,
    testId: test.id,
    result,
    timeSpent,
    saved: id != null,
    createdAt: new Date().toISOString(),
  });
  return reportId;
}

function zeroWriting(wordCount: number, reason: string, message: string): WritingReport {
  return {
    attempt_id: null,
    is_valid_attempt: false,
    invalid_reason: reason,
    message,
    overall_band: 0,
    criteria_scores: { task_response: 0, coherence_cohesion: 0, lexical_resource: 0, grammar_accuracy: 0 },
    word_count: wordCount,
    inline_rewrites: [],
    vault_items: [],
  };
}

/** Anti-gaming pre-check, then the evaluate-writing Edge Function. Throws BackendError when scoring fails. */
export async function submitWriting(test: FullTest, essay: string, timeSpent: number, mode: AttemptMode = "practice"): Promise<{ reportId: string; data: WritingReport }> {
  const check = writingPrecheck(essay);
  let data: WritingReport;
  if (!check.ok) {
    data = zeroWriting(countWords(essay), check.reason, check.message);
  } else {
    data = await evaluateWriting({
      task_type: test.taskType ?? "task2",
      essay,
      prompt_text: test.prompt,
      test_id: dbTestId(test) ?? undefined,
      mode,
      time_spent_seconds: Math.round(timeSpent),
    });
  }
  const reportId = data.attempt_id ?? localId("writing");
  useReportStore.getState().put(reportId, {
    kind: "writing",
    title: test.title,
    testId: test.id,
    prompt: test.prompt ?? "",
    essay,
    data,
    saved: data.attempt_id != null,
    createdAt: new Date().toISOString(),
  });
  return { reportId, data };
}

/** Uploads one .m4a recording to the private speaking-recordings bucket. Returns its object path. */
export async function uploadRecording(uri: string, session: string, name: string): Promise<string> {
  const sb = getSupabase();
  const userId = useAuthStore.getState().user?.id;
  if (!sb || !userId) throw new BackendError("not_configured", "Sign in to have your Speaking scored.");
  const path = `${userId}/${session}/${name}.m4a`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await sb.storage.from("speaking-recordings").upload(path, body, { contentType: "audio/mp4", upsert: true });
  if (error) throw new BackendError("upload_failed", "Couldn't upload your recording. Check your connection and try again.");
  return path;
}

/** Scores a full 3-part Speaking test (uses one speaking credit; refunded by the server if no speech is heard). */
export async function submitSpeaking(test: FullTest, responses: SpeakingAnswer[], timeSpent: number): Promise<{ reportId: string; data: SpeakingReport }> {
  const total = responses.reduce((a, r) => a + (r.duration_seconds ?? 0), 0);
  let data: SpeakingReport;
  if (total < 3) {
    data = {
      attempt_id: null,
      is_valid_attempt: false,
      invalid_reason: "too_short",
      message: "We couldn't hear enough speech to score this. Speak for the whole answer and try again.",
      overall_band: 0,
      criteria_scores: { fluency_coherence: 0, lexical_resource: 0, grammar_accuracy: 0, pronunciation: 0 },
      part_transcripts: [],
      vault_items: [],
    };
  } else {
    data = await evaluateSpeaking({ mode: "full_exam", responses, test_id: dbTestId(test) ?? undefined, time_spent_seconds: Math.round(timeSpent) });
    void useAuthStore.getState().refreshProfile();
  }
  const reportId = data.attempt_id ?? localId("speaking");
  useReportStore.getState().put(reportId, { kind: "speaking", title: test.title, testId: test.id, data, saved: data.attempt_id != null, createdAt: new Date().toISOString() });
  return { reportId, data };
}

/** Official IELTS overall rounding. */
export function roundOverall(bands: number[]): number {
  const avg = bands.reduce((a, b) => a + b, 0) / bands.length;
  const whole = Math.floor(avg);
  const frac = avg - whole;
  return frac < 0.25 ? whole : frac < 0.75 ? whole + 0.5 : whole + 1;
}

/** Saves the combined Full Mock Band Report (save_mock_exam RPC). */
export async function saveMockExam(sections: MockSection[], timeSpent: number): Promise<string> {
  const band = (m: MockSection["module"]) => sections.find((s) => s.module === m)?.band ?? 0;
  const attempt = (m: MockSection["module"]) => {
    const id = sections.find((s) => s.module === m)?.attemptId ?? null;
    return id && !id.startsWith("local-") ? id : null;
  };
  const overall = roundOverall([band("listening"), band("reading"), band("writing"), band("speaking")]);
  let id: string | null = null;
  const sb = getSupabase();
  if (sb && useAuthStore.getState().user) {
    const { data, error } = await sb.rpc("save_mock_exam", {
      p_listening: band("listening"),
      p_reading: band("reading"),
      p_writing_attempt: attempt("writing"),
      p_speaking_attempt: attempt("speaking"),
      p_time_spent_seconds: Math.round(timeSpent),
    });
    if (error) console.warn("[attempts] mock save failed", error.message);
    else id = (data as string | null) ?? null;
  }
  const reportId = id ?? localId("mock");
  useReportStore.getState().put(reportId, { kind: "mock", title: "Full Mock Exam", overall, sections, saved: id != null, createdAt: new Date().toISOString() });
  return reportId;
}

/** Rebuilds a report from a saved user_attempts row (opened from history, or after an app restart). */
export async function loadReport(id: string): Promise<Report | null> {
  const cached = useReportStore.getState().reports[id];
  if (cached) return cached;
  const sb = getSupabase();
  if (!sb || id.startsWith("local-")) return null;
  const { data: row, error } = await sb.from("user_attempts").select("*").eq("id", id).maybeSingle();
  if (error || !row) return null;
  const fb = (row.ai_feedback_json ?? {}) as Record<string, unknown>;
  const crit = (row.criteria_scores_json ?? {}) as Record<string, number>;
  const createdAt = String(row.created_at);
  const band = Number(row.overall_band);
  let report: Report | null = null;
  if (row.module === "listening" || row.module === "reading") {
    const review = (Array.isArray(fb.review) ? fb.review : []) as ObjectiveResult["review"];
    const correct = Number(crit.correct ?? review.filter((r) => r.isCorrect).length);
    const total = Number(crit.total ?? review.length);
    report = {
      kind: "objective",
      module: row.module,
      title: String(fb.title ?? (row.module === "listening" ? "Listening practice" : "Reading practice")),
      testId: String(row.test_id ?? ""),
      result: { correct, total, accuracy: total ? Math.round((correct / total) * 100) : 0, band, review, bySkill: {} },
      timeSpent: Number(row.time_spent_seconds ?? 0),
      saved: true,
      createdAt,
    };
  } else if (row.module === "writing") {
    report = {
      kind: "writing",
      title: "Writing practice",
      testId: String(row.test_id ?? ""),
      prompt: "",
      essay: String(row.user_input_text ?? ""),
      data: { inline_rewrites: [], vault_items: [], ...(fb as object), attempt_id: id, is_valid_attempt: row.is_valid_attempt, overall_band: band, criteria_scores: crit as never, word_count: Number(row.word_count ?? 0) } as WritingReport,
      saved: true,
      createdAt,
    };
  } else if (row.module === "speaking") {
    report = {
      kind: "speaking",
      title: "Speaking practice",
      testId: String(row.test_id ?? ""),
      data: { part_transcripts: [], vault_items: [], ...(fb as object), attempt_id: id, is_valid_attempt: row.is_valid_attempt, overall_band: band, criteria_scores: crit as never } as SpeakingReport,
      saved: true,
      createdAt,
    };
  } else if (row.module === "mock") {
    const sections: MockSection[] = (["listening", "reading", "writing", "speaking"] as const).map((m) => ({
      module: m,
      band: Number(crit[m] ?? 0),
      attemptId: m === "writing" ? ((fb.writing_attempt_id as string) ?? null) : m === "speaking" ? ((fb.speaking_attempt_id as string) ?? null) : null,
    }));
    report = { kind: "mock", title: "Full Mock Exam", overall: band, sections, saved: true, createdAt };
  }
  if (report) useReportStore.getState().put(id, report);
  return report;
}
