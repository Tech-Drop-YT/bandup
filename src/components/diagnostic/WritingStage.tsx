import { StyleSheet, Text, View } from "react-native";
import { ExamTextInput } from "@/components/ExamTextInput";
import { WRITING } from "@/content/diagnostic";
import { countWords } from "@/lib/scoring";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { KiloPrompt } from "./QuestionBlock";

export function WritingStage({ onFocusInput }: { onFocusInput?: () => void }) {
  const text = useDiagnosticStore((s) => s.writingText);
  const setText = useDiagnosticStore((s) => s.setWritingText);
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

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 18, gap: 14, borderWidth: 1, borderColor: colors.border },
  input: { minHeight: 220 },
  counterRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  track: { flex: 1, height: 6, borderRadius: 99, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: 6, borderRadius: 99, backgroundColor: colors.primary },
  count: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, minWidth: 56, textAlign: "right" },
});
