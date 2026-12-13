import { useCallback, useRef, useState } from "react";
import { Image, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Button } from "@/components/Button";
import { ExamTextInput } from "@/components/ExamTextInput";
import type { ChartData, FullTest } from "@/content/practiceTests";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { countWords } from "@/lib/tests";
import { colors, fonts } from "@/theme/tokens";
import { TestShell, confirmLeave, useCountdown } from "./TestShell";

type Props = {
  test: FullTest;
  seconds?: number;
  mode?: "practice" | "mock";
  onSubmit: (essay: string, timeSpent: number) => void;
  onExit: () => void;
  submitting?: boolean;
  /** Shown above the submit button (e.g. scoring failed); the essay is kept so it can be sent again. */
  error?: string | null;
};

const TASK_LABEL = { task1_academic: "Academic Task 1", task1_general: "General Task 1", task2: "Task 2" } as const;

/** Task prompt, live word counter, countdown and a tall answer box that stays above the keyboard. */
export function WritingRunner({ test, seconds, mode = "practice", onSubmit, onExit, submitting, error }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [essay, setEssay] = useState("");
  const [promptY, setPromptY] = useState(0);
  const essayRef = useRef(essay);
  essayRef.current = essay;
  const busy = useRef(false);
  busy.current = Boolean(submitting);
  const limit = seconds ?? test.timeLimitSeconds;
  const min = test.minWords ?? (test.taskType === "task2" ? 250 : 150);
  const words = countWords(essay);

  const submit = useCallback(
    (elapsed: number) => {
      if (busy.current) return;
      busy.current = true;
      onSubmit(essayRef.current, elapsed);
    },
    [onSubmit],
  );
  const clock = useCountdown(limit, () => submit(limit));
  const typing = keyboard > 0;

  return (
    <TestShell
      ref={scrollRef}
      title={mode === "mock" ? "Mock Exam · Writing" : test.title}
      subtitle={`Writing · ${TASK_LABEL[test.taskType ?? "task2"]} · ${min}+ words`}
      onBack={() => confirmLeave(onExit, "Your essay will be lost.")}
      close={mode === "mock"}
      timeLeft={clock.left}
      progress={words / min}
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={submitting ? "Scoring your essay…" : error ? "Try scoring again" : mode === "mock" ? "Submit Writing" : "Submit for AI feedback"}
            disabled={submitting || (words === 0 && mode !== "mock")}
            onPress={() => submit(Math.min(limit, clock.elapsed))}
          />
        </>
      }
    >
      <View style={styles.promptCard}>
        <Text style={styles.kicker}>{TASK_LABEL[test.taskType ?? "task2"].toUpperCase()}</Text>
        <Text style={styles.prompt}>{test.prompt}</Text>
        {test.chart ? <BarChart chart={test.chart} /> : null}
        {test.imageUrl ? <Image source={{ uri: test.imageUrl }} style={styles.image} resizeMode="contain" accessibilityLabel="Task chart" /> : null}
      </View>

      <View style={styles.answerCard} onLayout={(e) => setPromptY(e.nativeEvent.layout.y)}>
        <ExamTextInput
          multiline
          value={essay}
          onChangeText={setEssay}
          editable={!submitting}
          placeholder="Start writing your answer here…"
          accessibilityLabel="Your essay"
          // Bring the box to the top of the screen once the keyboard is up.
          onFocus={() => setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, promptY - 8), animated: true }), 350)}
          style={[styles.input, { minHeight: typing ? Math.max(180, height - keyboard - 190) : Math.max(320, height * 0.5) }]}
        />
        <View style={styles.counterRow}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(1, words / min) * 100}%`, backgroundColor: words >= min ? colors.success : colors.primary }]} />
          </View>
          <Text style={styles.count} accessibilityLiveRegion="polite">
            {words} / {min} words
          </Text>
        </View>
      </View>
    </TestShell>
  );
}

/** Simple horizontal bar chart for Task 1 data. */
export function BarChart({ chart }: { chart: ChartData }) {
  const max = Math.max(...chart.series.map((s) => s.value), 1);
  return (
    <View style={styles.chart} accessible accessibilityLabel={`${chart.title}. ${chart.series.map((s) => `${s.label} ${s.value}${chart.unit}`).join(", ")}`}>
      <Text style={styles.chartTitle}>{chart.title}</Text>
      {chart.series.map((s) => (
        <View key={s.label} style={styles.barRow}>
          <Text style={styles.barLabel}>{s.label}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.bar, { width: `${(s.value / max) * 100}%` }]} />
          </View>
          <Text style={styles.barValue}>
            {s.value}
            {chart.unit}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  promptCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.chip },
  kicker: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.6, color: "#B45309" },
  prompt: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 22, color: colors.ink },
  image: { width: "100%", height: 200, borderRadius: 12, backgroundColor: colors.sheet },
  answerCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.chip },
  input: { fontSize: 16, lineHeight: 24, color: colors.inkDeep, padding: 0 },
  counterRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.chip, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  count: { fontFamily: fonts.heading, fontSize: 13, color: colors.textSecondary },
  error: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.error, textAlign: "center" },
  chart: { backgroundColor: colors.sheet, borderRadius: 14, padding: 12, gap: 8 },
  chartTitle: { fontFamily: fonts.heading, fontSize: 13, color: colors.ink, marginBottom: 2 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  barLabel: { width: 62, fontFamily: fonts.body, fontSize: 12, color: colors.textBody },
  barTrack: { flex: 1, height: 14, borderRadius: 7, backgroundColor: colors.surface, overflow: "hidden" },
  bar: { height: 14, borderRadius: 7, backgroundColor: colors.primary },
  barValue: { width: 36, textAlign: "right", fontFamily: fonts.heading, fontSize: 12, color: colors.ink },
});
