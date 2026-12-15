/**
 * Turns the Quick Band Check answers into weakness_tracker rows, so the very first daily plan
 * already targets this student's weak spots (e.g. True/False/Not Given, Detail Listening).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { diagnosticSets } from "@/content/diagnostic";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";

export async function saveDiagnosticWeaknesses(sb: SupabaseClient, userId: string): Promise<void> {
  const d = useDiagnosticStore.getState();
  if (!d.scores) return;
  const { listening: LISTENING, reading: READING } = diagnosticSets(d.picks);
  const rows: { module: string; tag: string; attempts: number; mistakes: number }[] = [];
  if (!d.skipped?.listening) {
    const wrong = LISTENING.questions.filter((q, i) => d.listeningAnswers[i] !== q.answer).length;
    rows.push({ module: "listening", tag: "detail_listening", attempts: LISTENING.questions.length, mistakes: wrong });
  }
  if (!d.skipped?.reading) {
    const wrong = READING.questions.filter((q, i) => d.readingAnswers[i] !== q.answer).length;
    rows.push({ module: "reading", tag: "true_false_not_given", attempts: READING.questions.length, mistakes: wrong });
  }
  // Writing/Speaking: one data point each, a "mistake" when the band is under 6.0.
  if (!d.skipped?.writing) rows.push({ module: "writing", tag: "task_response", attempts: 1, mistakes: d.scores.writing < 6 ? 1 : 0 });
  if (!d.skipped?.speaking) rows.push({ module: "speaking", tag: "fluency_coherence", attempts: 1, mistakes: d.scores.speaking < 6 ? 1 : 0 });
  await Promise.all(
    rows.map((r) =>
      sb.rpc("bump_weakness", { p_user: userId, p_module: r.module, p_skill_tag: r.tag, p_attempts: r.attempts, p_mistakes: r.mistakes }).then(({ error }) => {
        if (error) console.warn("[diagnostic] weakness", r.tag, error.message);
      }),
    ),
  );
}
