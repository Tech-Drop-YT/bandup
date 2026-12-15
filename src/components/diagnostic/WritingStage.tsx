import { StyleSheet, Text, View } from "react-native";
import { ExamTextInput } from "@/components/ExamTextInput";
import { countWords } from "@/lib/scoring";
import { useDiagnosticSets, useDiagnosticStore } from "@/store/useDiagnosticStore";
import { colors, fonts } from "@/theme/tokens";
import { KiloPrompt } from "./QuestionBlock";

export function WritingStage({ onFocusInput }: { onFocusInput?: () => void }) {
  const text = useDiagnosticStore((s) => s.writingText);
  const setText = useDiagnosticStore((s) => s.setWritingText);
  const WRITING = useDiagnosticSets().writing;
  const words = countWords(text);
  const progress = Math.min(1, words / WRITING.targetWords);

  return (
    <>
      <KiloPrompt prompt={WRITING.prompt} />
      <View style={styles.card}>
        <ExamTextInput
          multiline
          value={text}
          onChangeText={setText}
          onFocus={onFocusInput}
          placeholder="Write your answer here…"
          accessibilityLabel="Your written answer"
          style={styles.input}
        />
        <View style={styles.counterRow}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={styles.count} accessibilityLiveRegion="polite">
            {words} / {WRITING.targetWords}
          </Text>
        </View>
      </View>
    </>
  );
}

/** Figma 1:899 answer card. */
const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 20, borderWidth: 1, borderColor: colors.chip },
  input: { minHeight: 222, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.inkDeep, padding: 0, textAlignVertical: "top" },
  counterRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.chip, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  count: { fontFamily: fonts.heading, fontSize: 13, lineHeight: 18, color: colors.textSecondary, minWidth: 51, textAlign: "right" },
});
