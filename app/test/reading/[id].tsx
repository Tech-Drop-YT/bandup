import { useCallback, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ReadingRunner } from "@/components/test/ReadingRunner";
import { LoadingScreen } from "@/components/test/TestShell";
import { MissingTest, finishRoadmap } from "@/components/test/screenBits";
import { saveObjectiveAttempt } from "@/lib/attempts";
import { gradeObjective, useFullTest } from "@/lib/tests";

/** Reading practice: collapsible passage, question navigator, T/F/NG, MCQ and fill-in-the-blank. */
export default function ReadingTestScreen() {
  const { id, roadmap } = useLocalSearchParams<{ id: string; roadmap?: string }>();
  const test = useFullTest(id);
  const [saving, setSaving] = useState(false);

  const onSubmit = useCallback(
    async (answers: Record<string, string>, timeSpent: number) => {
      if (!test) return;
      setSaving(true);
      const result = gradeObjective(test, answers);
      const attemptId = await saveObjectiveAttempt(test, result, timeSpent);
      finishRoadmap(roadmap);
      router.replace({ pathname: "/test/report/[attemptId]", params: { attemptId } });
    },
    [test, roadmap],
  );

  if (test === undefined) return <LoadingScreen />;
  if (!test || test.module !== "reading") return <MissingTest />;
  return <ReadingRunner test={test} onSubmit={onSubmit} onExit={() => router.back()} submitting={saving} />;
}
