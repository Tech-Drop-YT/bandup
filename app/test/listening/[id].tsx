import { useCallback, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ListeningRunner } from "@/components/test/ListeningRunner";
import { LoadingScreen } from "@/components/test/TestShell";
import { MissingTest, finishRoadmap } from "@/components/test/screenBits";
import { saveObjectiveAttempt } from "@/lib/attempts";
import { gradeObjective, listeningPlayable, useFullTest } from "@/lib/tests";

/** Listening practice: single-play audio, locked questions until Play, live countdown. */
export default function ListeningTestScreen() {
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
  if (!test || test.module !== "listening") return <MissingTest />;
  // Never play another test's script over these questions: no recording and no script means it can't be taken.
  if (!listeningPlayable(test)) return <MissingTest title="This recording isn't ready yet" body="This Listening test has no audio or script yet. Pick another test for now." />;
  return <ListeningRunner test={test} onSubmit={onSubmit} onExit={() => router.back()} submitting={saving} />;
}
