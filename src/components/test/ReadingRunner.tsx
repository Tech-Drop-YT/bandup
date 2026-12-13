import { useCallback, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Button } from "@/components/Button";
import { Tap } from "@/components/Tap";
import type { FullTest } from "@/content/practiceTests";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { colors, fonts } from "@/theme/tokens";
import { ObjectiveQuestions } from "./ObjectiveQuestions";
import { TestShell, confirmLeave, useCountdown } from "./TestShell";

type Props = {
  test: FullTest;
  seconds?: number;
  mode?: "practice" | "mock";
  onSubmit: (answers: Record<string, string>, timeSpent: number) => void;
  onExit: () => void;
  submitting?: boolean;
};

/** Collapsible passage pinned at the top, question navigator and questions below. */
export function ReadingRunner({ test, seconds, mode = "practice", onSubmit, onExit, submitting }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(true);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submitted = useRef(false);
  const limit = seconds ?? test.timeLimitSeconds;

  const submit = useCallback(
    (elapsed: number) => {
      if (submitted.current) return;
      submitted.current = true;
      onSubmit(answersRef.current, elapsed);
    },
    [onSubmit],
  );
  const clock = useCountdown(limit, () => submit(limit));
  const answered = test.questions.filter((q) => answers[q.id]?.trim()).length;
  // The passage folds away while typing so the answer box stays above the keyboard.
  const expanded = open && keyboard === 0;
  const paragraphs = test.passage ?? [];

  const passage = (
    <View style={styles.passageWrap}>
      <Tap
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={expanded ? "Hide passage" : "Show passage"}
        style={styles.passageHead}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.passageKicker}>READING PASSAGE</Text>
          <Text style={styles.passageTitle} numberOfLines={1}>
            {test.passageTitle ?? test.title}
          </Text>
        </View>
        <View style={styles.toggle}>
          <Text style={styles.toggleText}>{expanded ? "Hide" : "Show"}</Text>
        </View>
      </Tap>
      {expanded ? (
        <ScrollView style={{ maxHeight: height * 0.4 }} contentContainerStyle={styles.passageBody} nestedScrollEnabled showsVerticalScrollIndicator>
          {paragraphs.map((p, i) => (
            <View key={i} style={styles.para}>
              <Text style={styles.paraLetter}>{String.fromCharCode(65 + i)}</Text>
              <Text style={styles.paraText} selectable>
                {p}
              </Text>
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );

  return (
    <TestShell
      ref={scrollRef}
      title={mode === "mock" ? "Mock Exam · Reading" : test.title}
      subtitle={`Reading · ${test.questions.length} questions`}
      onBack={() => confirmLeave(onExit)}
      close={mode === "mock"}
      timeLeft={clock.left}
      progress={answered / Math.max(1, test.questions.length)}
      top={passage}
      footer={<Button label={submitting ? "Scoring…" : mode === "mock" ? "Submit Reading" : "Submit answers"} disabled={submitting} onPress={() => submit(clock.elapsed)} />}
    >
      <ObjectiveQuestions questions={test.questions} answers={answers} setAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))} scrollRef={scrollRef} />
    </TestShell>
  );
}

const styles = StyleSheet.create({
  passageWrap: { marginHorizontal: 20, marginBottom: 12, backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.chip, overflow: "hidden" },
  passageHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 16 },
  passageKicker: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.6, color: "#047857" },
  passageTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.ink },
  toggle: { borderRadius: 999, backgroundColor: colors.chip, paddingVertical: 6, paddingHorizontal: 12 },
  toggleText: { fontFamily: fonts.heading, fontSize: 12, color: colors.chipInk },
  passageBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  para: { flexDirection: "row", gap: 10 },
  paraLetter: { fontFamily: fonts.brand, fontSize: 14, lineHeight: 24, color: colors.primary, width: 14 },
  paraText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 24, color: colors.textBody },
});
