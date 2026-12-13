import { useCallback, useRef } from "react";
import { Platform, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { Tap } from "@/components/Tap";
import type { TestQuestion } from "@/content/practiceTests";
import { colors, fonts } from "@/theme/tokens";
import { QuestionCard } from "./QuestionCard";

/** Remembers where each question card sits so the navigator and focused inputs can scroll to it. */
export function useQuestionScroll(scrollRef: React.RefObject<ScrollViewInstance | null>) {
  const ys = useRef<Record<string, number>>({});
  const base = useRef(0);
  const onBaseLayout = useCallback((e: { nativeEvent: { layout: { y: number } } }) => {
    base.current = e.nativeEvent.layout.y;
  }, []);
  const onLayoutFor = useCallback((id: string) => (e: { nativeEvent: { layout: { y: number } } }) => {
    ys.current[id] = e.nativeEvent.layout.y;
  }, []);
  const scrollTo = useCallback(
    (id: string, delay = 0) => {
      const go = () => {
        const y = ys.current[id];
        if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y + base.current - 12), animated: true });
      };
      if (delay) setTimeout(go, delay);
      else go();
    },
    [scrollRef],
  );
  return { onLayoutFor, scrollTo, onBaseLayout };
}

type Props = {
  questions: TestQuestion[];
  answers: Record<string, string>;
  setAnswer: (id: string, value: string) => void;
  scrollRef: React.RefObject<ScrollViewInstance | null>;
  disabled?: boolean;
};

/** Question navigator chips + every question card. */
export function ObjectiveQuestions({ questions, answers, setAnswer, scrollRef, disabled }: Props) {
  const { onLayoutFor, scrollTo, onBaseLayout } = useQuestionScroll(scrollRef);
  return (
    <View style={{ gap: 14 }} onLayout={onBaseLayout}>
      <View style={styles.nav} accessibilityLabel="Question navigator">
        {questions.map((q, i) => {
          const done = Boolean(answers[q.id]?.trim());
          return (
            <Tap
              key={q.id}
              onPress={() => scrollTo(q.id)}
              accessibilityRole="button"
              accessibilityLabel={`Question ${i + 1}${done ? ", answered" : ""}`}
              style={[styles.chip, done ? { backgroundColor: colors.primary, borderColor: colors.primary } : null]}
            >
              <Text style={[styles.chipText, done && { color: colors.white }]}>{i + 1}</Text>
            </Tap>
          );
        })}
        <Text style={styles.count}>
          {questions.filter((q) => answers[q.id]?.trim()).length}/{questions.length} answered
        </Text>
      </View>
      {questions.map((q, i) => (
        <View key={q.id} onLayout={onLayoutFor(q.id)}>
          <QuestionCard
            index={i}
            question={q}
            value={answers[q.id]}
            onChange={(v) => setAnswer(q.id, v)}
            disabled={disabled}
            // Wait for the keyboard to open, then keep the input in view.
            onFocusInput={() => scrollTo(q.id, Platform.OS === "android" ? 350 : 250)}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  chip: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.track, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipText: { fontFamily: fonts.heading, fontSize: 14, color: colors.ink },
  count: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary, marginLeft: 4 },
});
