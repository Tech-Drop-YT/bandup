import { StyleSheet, Text, View } from "react-native";
import { KiloHead } from "@/components/mascot/KiloHead";
import { Radio, Selectable } from "@/components/onboarding/Selectable";
import { colors, fonts } from "@/theme/tokens";

type Props = {
  index: number;
  total: number;
  prompt: string;
  options: readonly string[];
  selected: number | null;
  onSelect: (option: number) => void;
  disabled?: boolean;
};

/** Kilo + "Question X of N" pill, the question, and radio option rows. */
export function QuestionBlock({ index, total, prompt, options, selected, onSelect, disabled = false }: Props) {
  return (
    <View style={{ gap: 16 }}>
      <QuestionCounter index={index} total={total} />
      <Text style={styles.prompt} accessibilityRole="header">
        {index + 1}. {prompt}
      </Text>
      <View style={{ gap: 10, opacity: disabled ? 0.5 : 1 }} accessibilityState={{ disabled }}>
        {options.map((option, i) => (
          <Selectable
            key={option}
            shape="pill"
            selected={selected === i}
            onPress={() => {
              if (!disabled) onSelect(i);
            }}
            accessibilityLabel={disabled ? `${option}. Locked until the audio plays.` : option}
            style={styles.option}
          >
            <Text style={styles.optionText}>{option}</Text>
            <Radio selected={selected === i} />
          </Selectable>
        ))}
      </View>
    </View>
  );
}

export function QuestionCounter({ index, total }: { index: number; total: number }) {
  return (
    <View style={styles.counterRow}>
      <KiloHead width={52} />
      <View style={styles.counterWrap}>
        <View style={styles.tail} />
        <View style={styles.counter}>
          <Text style={styles.counterText}>
            Question {index + 1} of {total}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Kilo beside a white prompt card (Writing / Speaking). */
export function KiloPrompt({ prompt }: { prompt: string }) {
  return (
    <View style={styles.counterRow}>
      <KiloHead width={58} />
      <View style={[styles.counterWrap, { flex: 1 }]}>
        <View style={styles.tail} />
        <View style={[styles.counter, { flexShrink: 1, paddingVertical: 10 }]}>
          <Text style={styles.promptCard}>{prompt}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  counterRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  counterWrap: { flexDirection: "row", alignItems: "center" },
  tail: { width: 12, height: 12, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }], marginRight: -7, borderRadius: 2 },
  counter: { backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  counterText: { fontFamily: fonts.heading, fontSize: 15, color: colors.textPrimary },
  promptCard: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.textPrimary },
  prompt: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: colors.textPrimary },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 16, paddingLeft: 18, paddingRight: 16 },
  optionText: { flex: 1, fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.textPrimary },
});
