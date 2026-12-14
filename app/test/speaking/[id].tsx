import { useCallback, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ProgressCard, useStepTicker } from "@/components/test/ProgressCard";
import { SpeakingRunner } from "@/components/test/SpeakingRunner";
import { LoadingScreen } from "@/components/test/TestShell";
import { MissingTest, finishRoadmap } from "@/components/test/screenBits";
import type { SpeakingAnswer } from "@/lib/backend";
import { submitSpeaking } from "@/lib/attempts";
import { scoringErrorMessage } from "@/lib/errors";
import { useFullTest } from "@/lib/tests";
import { useAuthStore } from "@/store/useAuthStore";

/**
 * 3-part AI Speaking Examiner. Each answer is recorded as .m4a, uploaded to the private
 * speaking-recordings bucket and scored by evaluate-speaking (full_exam: uses one credit,
 * refunded by the server when no speech is heard; under 3 seconds in total scores 0.0).
 */
const SCORING_STEPS = ["Uploading audio…", "Analyzing fluency…", "Scoring pronunciation & grammar…", "Writing your report…"];

export default function SpeakingTestScreen() {
  const { id, roadmap } = useLocalSearchParams<{ id: string; roadmap?: string }>();
  const test = useFullTest(id);
  const credits = useAuthStore((s) => s.profile?.speaking_credits ?? 0);
  const [pending, setPending] = useState<{ answers: SpeakingAnswer[]; timeSpent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const step = useStepTicker(busy, SCORING_STEPS.length, 7000);

  const score = useCallback(
    async (answers: SpeakingAnswer[], timeSpent: number) => {
      if (!test) return;
      setPending({ answers, timeSpent });
      setBusy(true);
      setError(null);
      setDetail(null);
      try {
        const recorded = answers.filter((a) => a.audio_path);
        const anyAudio = recorded.length > 0;
        const totalSeconds = answers.reduce((a, r) => a + (r.duration_seconds ?? 0), 0);
        if (!anyAudio && totalSeconds >= 3) throw new Error("no_audio");
        const { reportId, data } = await submitSpeaking(test, anyAudio ? recorded : answers, timeSpent, setDetail);
        if (data.is_valid_attempt) finishRoadmap(roadmap);
        router.replace({ pathname: "/test/report/[attemptId]", params: { attemptId: reportId } });
      } catch (e) {
        setError(
          e instanceof Error && e.message === "no_audio"
            ? "Your answers couldn't be uploaded. Check that the microphone is allowed, you're signed in and online, then try the test again."
            : scoringErrorMessage(e),
        );
        console.warn("[speaking] scoring failed", e instanceof Error ? e.message : e);
        setBusy(false);
      }
    },
    [test, roadmap],
  );

  if (test === undefined) return <LoadingScreen />;
  if (!test || test.module !== "speaking" || !test.speaking) return <MissingTest />;

  if (pending) {
    return (
      <ProgressCard
        title="Your AI examiner is listening"
        steps={SCORING_STEPS}
        current={step}
        detail={detail}
        error={busy ? null : error}
        onRetry={() => void score(pending.answers, pending.timeSpent)}
        retryLabel="Try scoring again"
        onExit={() => router.back()}
      />
    );
  }

  return <SpeakingRunner test={test} credits={credits} onSubmit={(a, t) => void score(a, t)} onExit={() => router.back()} />;
}
