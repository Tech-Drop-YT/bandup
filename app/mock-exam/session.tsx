import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/Button";
import { Critter } from "@/components/cast/Critter";
import { ListeningRunner } from "@/components/test/ListeningRunner";
import { ReadingRunner } from "@/components/test/ReadingRunner";
import { SpeakingRunner } from "@/components/test/SpeakingRunner";
import { ProgressCard } from "@/components/test/ProgressCard";
import { finishRoadmap } from "@/components/test/screenBits";
import { TestShell, fmtClock } from "@/components/test/TestShell";
import { WritingRunner } from "@/components/test/WritingRunner";
import { withSamples } from "@/components/test/TestRow";
import { MOCK_TIMINGS, firstSample, type FullTest } from "@/content/practiceTests";
import { saveMockExam, saveObjectiveAttempt, submitSpeaking, submitWriting } from "@/lib/attempts";
import { withTimeout, type SpeakingAnswer } from "@/lib/backend";
import { useDashboard, type Module } from "@/lib/dashboard";
import { scoringErrorMessage } from "@/lib/errors";
import { gradeObjective, listeningPlayable, loadFullTest } from "@/lib/tests";
import { useAuthStore } from "@/store/useAuthStore";
import type { MockSection } from "@/store/useReportStore";
import { colors, fonts } from "@/theme/tokens";

type Stage = "intro" | "loading" | "listening" | "reading" | "writing" | "speaking" | "scoring" | { between: Module };
const ORDER: Module[] = ["listening", "reading", "writing", "speaking"];
const LABEL: Record<Module, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };

/**
 * Full Timed Mock Exam: Listening -> Reading -> Writing -> Speaking back to back with strict
 * timers (each section submits itself at 0:00), then one combined Full Mock Band Report.
 * Writing is scored in the background while the Speaking section runs.
 */
export default function MockExamSession() {
  const { tests: dbTests } = useDashboard();
  const credits = useAuthStore((s) => s.profile?.speaking_credits ?? 0);
  const [stage, setStage] = useState<Stage>("intro");
  const [tests, setTests] = useState<Record<Module, FullTest> | null>(null);
  const [status, setStatus] = useState(0);
  const [detail, setDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sections = useRef<Partial<Record<Module, MockSection>>>({});
  const writingJob = useRef<Promise<MockSection> | null>(null);
  const startedAt = useRef(0);
  // Opened from the Home path in the final two weeks: finishing the mock ticks that node.
  const { roadmap } = useLocalSearchParams<{ roadmap?: string }>();
  const roadmapRef = useRef(roadmap);

  const start = async () => {
    setStage("loading");
    const pool = withSamples(dbTests);
    const pick = async (m: Module): Promise<FullTest> => {
      const candidates = pool.filter((t) => t.module === m);
      for (const c of candidates) {
        const full = await withTimeout(loadFullTest(c.id), 15_000, "Loading the test").catch(() => null);
        if (full && (m !== "writing" || full.taskType === "task2") && (m === "writing" || m === "speaking" || full.questions.length) && (m !== "listening" || listeningPlayable(full))) return full;
      }
      return firstSample(m);
    };
    const [listening, reading, writing, speaking] = await Promise.all(ORDER.map(pick));
    setTests({ listening, reading, writing, speaking });
    startedAt.current = Date.now();
    setStage("listening");
  };

  const exit = () => (router.canGoBack() ? router.back() : router.replace("/practice"));

  const finishObjective = useCallback(
    async (m: "listening" | "reading", answers: Record<string, string>, timeSpent: number) => {
      if (!tests) return;
      const result = gradeObjective(tests[m], answers);
      const attemptId = await saveObjectiveAttempt(tests[m], result, timeSpent, "mock_exam");
      sections.current[m] = { module: m, band: result.band, attemptId, note: `${result.correct}/${result.total} correct` };
      setStage({ between: m === "listening" ? "reading" : "writing" });
    },
    [tests],
  );

  const finishWriting = useCallback(
    (essay: string, timeSpent: number) => {
      if (!tests) return;
      writingJob.current = submitWriting(tests.writing, essay, timeSpent, "mock_exam")
        .then(({ reportId, data }) => ({ module: "writing" as const, band: data.overall_band, attemptId: reportId, note: data.is_valid_attempt ? `${data.word_count} words` : "Not scorable" }))
        .catch((e) => ({ module: "writing" as const, band: 0, attemptId: null, note: scoringErrorMessage(e) }));
      setStage({ between: "speaking" });
    },
    [tests],
  );

  const finishSpeaking = useCallback(
    async (answers: SpeakingAnswer[], timeSpent: number) => {
      if (!tests) return;
      setStage("scoring");
      setError(null);
      setStatus(0);
      const recorded = answers.filter((a) => a.audio_path);
      const speaking: MockSection = await submitSpeaking(tests.speaking, recorded.length ? recorded : answers, timeSpent, setDetail)
        .then(({ reportId, data }) => ({ module: "speaking" as const, band: data.overall_band, attemptId: reportId, note: data.is_valid_attempt ? undefined : "Not enough speech" }))
        .catch((e) => ({ module: "speaking" as const, band: 0, attemptId: null, note: scoringErrorMessage(e) }));
      setStatus(1);
      setDetail(null);
      const writing = (await writingJob.current) ?? { module: "writing" as const, band: 0, attemptId: null };
      const all = [sections.current.listening, sections.current.reading, writing, speaking].map(
        (s, i) => s ?? { module: ORDER[i], band: 0, attemptId: null, note: "Not taken" },
      ) as MockSection[];
      finalSections.current = all;
      await saveAndOpen(all);
    },
    [tests],
  );

  const finalSections = useRef<MockSection[] | null>(null);
  const saveAndOpen = async (all: MockSection[]) => {
    setStatus(2);
    setError(null);
    try {
      const reportId = await withTimeout(saveMockExam(all, (Date.now() - startedAt.current) / 1000), 20_000, "Saving your report");
      // Only a mock with at least one scored section counts for today's plan.
      if (all.some((s) => s.band > 0)) finishRoadmap(roadmapRef.current);
      router.replace({ pathname: "/test/report/[attemptId]", params: { attemptId: reportId } });
    } catch (e) {
      console.warn("[mock] saving the report failed", e instanceof Error ? e.message : e);
      setError(scoringErrorMessage(e));
    }
  };

  if (stage === "intro") {
    const plan = [
      { m: "listening" as const, t: `Recording plays once, then ${fmtClock(MOCK_TIMINGS.listeningAnswerSeconds)} to answer` },
      { m: "reading" as const, t: `One passage, ${fmtClock(MOCK_TIMINGS.readingSeconds)}` },
      { m: "writing" as const, t: `Task 2 essay, ${fmtClock(MOCK_TIMINGS.writingSeconds)}` },
      { m: "speaking" as const, t: "Parts 1, 2 and 3 with the AI examiner (uses 1 credit)" },
    ];
    return (
      <TestShell title="Full Timed Mock Exam" subtitle="All 4 skills · about 1 hour 20 min" onBack={exit} close footer={<Button label="Start the mock exam" onPress={() => void start()} />}>
        <View style={styles.hero}>
          <Critter who="kilo" size={100} mood="think" enter />
          <Text style={styles.heroTitle}>Exam conditions start now</Text>
          <Text style={styles.small}>Each section has a strict timer and submits itself at 0:00. You can't go back to a finished section.</Text>
        </View>
        {plan.map((p, i) => (
          <View key={p.m} style={styles.step}>
            <View style={styles.stepNum}>
              <Text style={styles.stepNumText}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{LABEL[p.m]}</Text>
              <Text style={[styles.small, { textAlign: "left" }]}>{p.t}</Text>
            </View>
          </View>
        ))}
        {credits <= 0 ? <Text style={[styles.small, { color: colors.error }]}>You have no Speaking credits, so the Speaking section will score 0.0.</Text> : null}
      </TestShell>
    );
  }

  if (stage === "scoring") {
    return (
      <ProgressCard
        title="Building your Full Mock Band Report"
        steps={["Scoring your Speaking…", "Finishing your Writing score…", "Combining all 4 bands…"]}
        current={status}
        detail={detail}
        error={error}
        onRetry={() => finalSections.current && void saveAndOpen(finalSections.current)}
        onExit={exit}
      />
    );
  }

  if (stage === "loading" || !tests) {
    return (
      <View style={styles.center}>
        <Critter who="kilo" size={110} mood="calm" />
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.stepTitle}>Preparing your exam…</Text>
      </View>
    );
  }

  if (typeof stage === "object") {
    const next = stage.between;
    const doneIdx = ORDER.indexOf(next);
    return (
      <View style={styles.center}>
        <Critter who="kilo" size={120} mood="happy" gesture="wave" enter />
        <Text style={styles.heroTitle}>{LABEL[ORDER[doneIdx - 1]]} submitted</Text>
        <Text style={[styles.small, { textAlign: "center" }]}>Next up: {LABEL[next]}. The timer starts as soon as you continue.</Text>
        <View style={styles.dots}>
          {ORDER.map((m, i) => (
            <View key={m} style={[styles.dot, i < doneIdx && { backgroundColor: colors.primary }]} />
          ))}
        </View>
        <View style={{ alignSelf: "stretch" }}>
          <Button label={`Start ${LABEL[next]}`} onPress={() => setStage(next)} />
        </View>
      </View>
    );
  }

  if (stage === "listening")
    return <ListeningRunner test={tests.listening} mode="mock" answerSeconds={MOCK_TIMINGS.listeningAnswerSeconds} onSubmit={(a, t) => void finishObjective("listening", a, t)} onExit={exit} />;
  if (stage === "reading") return <ReadingRunner test={tests.reading} mode="mock" seconds={MOCK_TIMINGS.readingSeconds} onSubmit={(a, t) => void finishObjective("reading", a, t)} onExit={exit} />;
  if (stage === "writing") return <WritingRunner test={tests.writing} mode="mock" seconds={MOCK_TIMINGS.writingSeconds} onSubmit={finishWriting} onExit={exit} />;
  return <SpeakingRunner test={tests.speaking} mode="mock" credits={credits} onSubmit={(a, t) => void finishSpeaking(a, t)} onExit={exit} />;
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 8, paddingVertical: 8 },
  heroTitle: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.ink, textAlign: "center" },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.textSecondary, textAlign: "center" },
  step: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: colors.chip },
  stepNum: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontFamily: fonts.brand, fontSize: 16, color: colors.primary },
  stepTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.ink, textAlign: "left" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24, backgroundColor: colors.sheet },
  dots: { flexDirection: "row", gap: 8, marginVertical: 8 },
  dot: { width: 36, height: 6, borderRadius: 3, backgroundColor: colors.track },
});
