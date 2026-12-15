import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TFNG_OPTIONS } from "@/content/diagnostic";
import { useDiagnosticSets, useDiagnosticStore } from "@/store/useDiagnosticStore";
import { colors, fonts } from "@/theme/tokens";
import { QuestionBlock } from "./QuestionBlock";

export function ReadingStage() {
  const questionIndex = useDiagnosticStore((s) => s.questionIndex);
  const answers = useDiagnosticStore((s) => s.readingAnswers);
  const answer = useDiagnosticStore((s) => s.answerReading);
  const [expanded, setExpanded] = useState(false);
  const READING = useDiagnosticSets().reading;
  const q = READING.questions[questionIndex];
  const selected = answers[questionIndex];

  return (
    <>
      <View style={styles.passage}>
        <View style={{ gap: 12 }}>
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
        </View>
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
          numberFont="heading"
        />
      ) : null}
    </>
  );
}

/** Figma 1:689 passage card. */
const styles = StyleSheet.create({
  passage: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 20, borderWidth: 1, borderColor: colors.chip },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.09, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.textBody },
  fullScroll: { maxHeight: 300 },
  toggle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.primary, textDecorationLine: "underline" },
});
