import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/Button";
import { KiloHead } from "@/components/mascot/KiloHead";
import { SpeakingRunner } from "@/components/test/SpeakingRunner";
import { LoadingScreen } from "@/components/test/TestShell";
import { MissingTest, finishRoadmap } from "@/components/test/screenBits";
import type { SpeakingAnswer } from "@/lib/backend";
import { submitSpeaking } from "@/lib/attempts";
import { scoringErrorMessage } from "@/lib/errors";
import { useFullTest } from "@/lib/tests";
import { useAuthStore } from "@/store/useAuthStore";
import { colors, fonts } from "@/theme/tokens";

/**
 * 3-part AI Speaking Examiner. Each answer is recorded as .m4a, uploaded to the private
 * speaking-recordings bucket and scored by evaluate-speaking (full_exam: uses one credit,
 * refunded by the server when no speech is heard; under 3 seconds in total scores 0.0).
 */
export default function SpeakingTestScreen() {
  const { id, roadmap } = useLocalSearchParams<{ id: string; roadmap?: string }>();
  const test = useFullTest(id);
  const credits = useAuthStore((s) => s.profile?.speaking_credits ?? 0);
  const [pending, setPending] = useState<{ answers: SpeakingAnswer[]; timeSpent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const score = useCallback(
    async (answers: SpeakingAnswer[], timeSpent: number) => {
      if (!test) return;
      setPending({ answers, timeSpent });
      setBusy(true);
      setError(null);
      try {
        const recorded = answers.filter((a) => a.audio_path);
        const anyAudio = recorded.length > 0;
        const totalSeconds = answers.reduce((a, r) => a + (r.duration_seconds ?? 0), 0);
        if (!anyAudio && totalSeconds >= 3) throw new Error("no_audio");
        const { reportId, data } = await submitSpeaking(test, anyAudio ? recorded : answers, timeSpent);
        if (data.is_valid_attempt) finishRoadmap(roadmap);
        router.replace({ pathname: "/test/report/[attemptId]", params: { attemptId: reportId } });
      } catch (e) {
        setError(
          e instanceof Error && e.message === "no_audio"
            ? "Your answers couldn't be uploaded. Check that the microphone is allowed, you're signed in and online, then try the test again."
            : scoringErrorMessage(e),
        );
        setBusy(false);
      }
    },
    [test, roadmap],
  );

  if (test === undefined) return <LoadingScreen />;
  if (!test || test.module !== "speaking" || !test.speaking) return <MissingTest />;

  if (pending) {
    return (
      <View style={styles.root}>
        <KiloHead width={96} />
        {busy ? (
          <>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={styles.title}>Your AI examiner is listening…</Text>
            <Text style={styles.body}>Scoring fluency, vocabulary, grammar and pronunciation. This can take up to a minute.</Text>
          </>
        ) : (
          <>
            <Text style={styles.title}>We couldn't score this yet</Text>
            <Text style={[styles.body, { color: colors.error }]}>{error}</Text>
            <View style={{ alignSelf: "stretch", gap: 10 }}>
              <Button label="Try scoring again" onPress={() => void score(pending.answers, pending.timeSpent)} />
              <Button label="Back to Practice" variant="secondary" onPress={() => router.back()} />
            </View>
          </>
        )}
      </View>
    );
  }

  return <SpeakingRunner test={test} credits={credits} onSubmit={(a, t) => void score(a, t)} onExit={() => router.back()} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24, backgroundColor: colors.sheet },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, textAlign: "center" },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: "center" },
});
