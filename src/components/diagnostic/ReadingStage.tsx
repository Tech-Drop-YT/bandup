import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { READING, TFNG_OPTIONS } from "@/content/diagnostic";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { QuestionBlock } from "./QuestionBlock";

export function ReadingStage() {
  const questionIndex = useDiagnosticStore((s) => s.questionIndex);
  const answers = useDiagnosticStore((s) => s.readingAnswers);
  const answer = useDiagnosticStore((s) => s.answerReading);
  const [expanded, setExpanded] = useState(false);
  const q = READING.questions[questionIndex];
  const selected = answers[questionIndex];

  return (
    <>
      <View style={styles.passage}>
        <Text style={styles.title}>{READING.title}</Text>
        {expanded ? (
          <ScrollView style={styles.fullScroll} nestedScrollEnabled showsVerticalScrollIndicator>
            <View style={{ gap: 10 }}>
              {READING.passage.map((p, i) => (
                <Text key={i} style={styles.body}>
                  {p}
                </Text>
              ))}
            </View>
          </ScrollView>
        ) : (
          <Text style={styles.body} numberOfLines={READING.excerptLines}>
            {READING.passage[0]}
          </Text>
        )}
        <Pressable onPress={() => setExpanded((v) => !v)} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.toggle}>{expanded ? "Show less" : "Click to view more"}</Text>
        </Pressable>
      </View>

      {q ? (
        <QuestionBlock
          index={questionIndex}
          total={READING.questions.length}
          prompt={q.statement}
          options={TFNG_OPTIONS}
          selected={selected ? TFNG_OPTIONS.indexOf(selected) : null}
          onSelect={(i) => answer(questionIndex, TFNG_OPTIONS[i])}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  passage: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 18, gap: 10, borderWidth: 1, borderColor: colors.border },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, color: colors.textPrimary },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textBody },
  fullScroll: { maxHeight: 300 },
  toggle: { fontFamily: fonts.bodySemibold, fontSize: 14, color: colors.primary, textDecorationLine: "underline" },
});
