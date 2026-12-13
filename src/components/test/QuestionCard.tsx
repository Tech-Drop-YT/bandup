import { Pressable, StyleSheet, Text, View } from "react-native";
import { ExamTextInput } from "@/components/ExamTextInput";
import { Tap } from "@/components/Tap";
import { TFNG_CHOICES, type TestQuestion } from "@/content/practiceTests";
import { colors, fonts } from "@/theme/tokens";

type Props = {
  index: number;
  question: TestQuestion;
  value: string | undefined;
  onChange: (value: string) => void;
  disabled?: boolean;
  onFocusInput?: () => void;
};

const KIND_LABEL: Record<TestQuestion["kind"], string> = { mcq: "Choose one", tfng: "True / False / Not Given", gap: "Fill in the blank" };

/** One question: MCQ, True/False/Not Given or fill-in-the-blank (ExamTextInput, no autocorrect). */
export function QuestionCard({ index, question: q, value, onChange, disabled = false, onFocusInput }: Props) {
  const options = q.kind === "tfng" ? [...TFNG_CHOICES] : (q.options ?? []);
  return (
    <View style={[styles.card, disabled && { opacity: 0.45 }]} accessibilityState={{ disabled }}>
      <View style={styles.topRow}>
        <View style={styles.num}>
          <Text style={styles.numText}>{index + 1}</Text>
        </View>
        <Text style={styles.kind}>{q.wordLimit && q.kind === "gap" ? q.wordLimit : KIND_LABEL[q.kind]}</Text>
      </View>
      <Text style={styles.prompt}>{q.prompt}</Text>
      {q.kind === "gap" ? (
        <View style={[styles.inputBox, value ? { borderColor: colors.primary } : null]}>
          <ExamTextInput
            value={value ?? ""}
            onChangeText={onChange}
            editable={!disabled}
            onFocus={onFocusInput}
            placeholder="Type your answer"
            accessibilityLabel={`Answer for question ${index + 1}`}
            autoCapitalize="none"
            returnKeyType="done"
            style={styles.input}
          />
        </View>
      ) : (
        <View style={q.kind === "tfng" ? styles.tfngRow : { gap: 10 }}>
          {options.map((o, i) => {
            const on = value === o;
            const tone = { borderColor: on ? colors.ink : colors.chip, backgroundColor: on ? colors.primaryTint : colors.surface };
            const a11y = { accessibilityRole: "radio" as const, accessibilityState: { selected: on, disabled }, accessibilityLabel: o };
            if (q.kind === "tfng") {
              // Static style on the Pressable itself so the three pills share the row (flex: 1).
              return (
                <Pressable key={o} disabled={disabled} onPress={() => onChange(o)} {...a11y} style={[styles.tfng, tone]}>
                  <Text style={styles.tfngText} numberOfLines={1}>
                    {o}
                  </Text>
                </Pressable>
              );
            }
            return (
              <Tap key={o} disabled={disabled} onPress={() => onChange(o)} {...a11y} style={({ pressed }) => [styles.option, tone, { opacity: pressed ? 0.9 : 1 }]}>
                <View style={[styles.letter, on && { backgroundColor: colors.ink }]}>
                  <Text style={[styles.letterText, on && { color: colors.white }]}>{String.fromCharCode(65 + i)}</Text>
                </View>
                <Text style={styles.optionText} numberOfLines={3}>
                  {o}
                </Text>
              </Tap>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.chip },
  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  numText: { fontFamily: fonts.brand, fontSize: 14, color: colors.primary },
  kind: { flex: 1, fontFamily: fonts.heading, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, color: colors.textSubtle, textTransform: "uppercase" },
  prompt: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 22, color: colors.ink },
  inputBox: { borderRadius: 14, borderWidth: 1.5, borderColor: colors.inputBorder, backgroundColor: colors.inputFill, paddingHorizontal: 14, height: 50, justifyContent: "center" },
  input: { padding: 0, fontSize: 16, color: colors.inkDeep },
  tfngRow: { flexDirection: "row", gap: 8 },
  tfng: { flex: 1, minHeight: 46, borderRadius: 999, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  option: { minHeight: 50, borderRadius: 16, borderWidth: 1.5, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  tfngText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.inkDeep, textAlign: "center" },
  letter: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.chip, alignItems: "center", justifyContent: "center" },
  letterText: { fontFamily: fonts.heading, fontSize: 13, color: colors.chipInk },
  optionText: { flex: 1, fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.inkDeep },
});
