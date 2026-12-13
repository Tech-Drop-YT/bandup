import { useCallback, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { WritingRunner } from "@/components/test/WritingRunner";
import { LoadingScreen } from "@/components/test/TestShell";
import { MissingTest, finishRoadmap } from "@/components/test/screenBits";
import { submitWriting } from "@/lib/attempts";
import { scoringErrorMessage } from "@/lib/errors";
import { useFullTest } from "@/lib/tests";

/**
 * Writing practice: Task 1 or Task 2 prompt, word counter, countdown and a tall answer box.
 * On submit: anti-gaming pre-check on the phone (under 15 unique words or gibberish = 0.0),
 * then the evaluate-writing Edge Function, then the AI Writing Report.
 */
export default function WritingTestScreen() {
  const { id, roadmap } = useLocalSearchParams<{ id: string; roadmap?: string }>();
  const test = useFullTest(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = useCallback(
    async (essay: string, timeSpent: number) => {
      if (!test) return;
      setBusy(true);
      setError(null);
      try {
        const { reportId, data } = await submitWriting(test, essay, timeSpent);
        if (data.is_valid_attempt) finishRoadmap(roadmap);
        router.replace({ pathname: "/test/report/[attemptId]", params: { attemptId: reportId } });
      } catch (e) {
        setError(scoringErrorMessage(e));
        setBusy(false);
      }
    },
    [test, roadmap],
  );

  if (test === undefined) return <LoadingScreen />;
  if (!test || test.module !== "writing") return <MissingTest />;
  return <WritingRunner test={test} onSubmit={onSubmit} onExit={() => router.back()} submitting={busy} error={error} />;
}
