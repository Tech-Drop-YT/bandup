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
  /** Figma numbers the Listening question in Fredoka and the Reading one in Nunito. */
  numberFont?: "brand" | "heading";
};

/** Kilo + "Question X of N" pill, the question, and radio option rows. */
export function QuestionBlock({ index, total, prompt, options, selected, onSelect, disabled = false, numberFont = "brand" }: Props) {
  return (
    <View style={{ gap: 22 }}>
      <QuestionCounter index={index} total={total} />
      <View style={{ gap: 18 }}>
      <View style={styles.promptRow}>
        <Text style={numberFont === "brand" ? styles.numberBrand : styles.numberHeading}>{index + 1}.</Text>
        <Text style={styles.prompt} accessibilityRole="header">
          {prompt}
        </Text>
      </View>
      <View style={{ gap: 16, opacity: disabled ? 0.4 : 1 }} accessibilityState={{ disabled }}>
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
            borderWidth={2}
            idleBorderColor={colors.chip}
          >
            <Text style={styles.optionText}>{option}</Text>
            <Radio selected={selected === i} />
          </Selectable>
        ))}
      </View>
      </View>
    </View>
  );
}

export function QuestionCounter({ index, total }: { index: number; total: number }) {
  return (
    <View style={styles.counterRow}>
      <KiloHead width={63} />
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
      <KiloHead width={63} />
      <View style={[styles.counterWrap, { flex: 1 }]}>
        <View style={styles.tail} />
        <View style={[styles.counter, { flexShrink: 1, paddingVertical: 10, paddingHorizontal: 12 }]}>
          <Text style={styles.promptCard}>{prompt}</Text>
        </View>
      </View>
    </View>
  );
}

/** Figma 1:417 / 1:689 question block. */
const styles = StyleSheet.create({
  counterRow: { flexDirection: "row", alignItems: "center", gap: 22 },
  counterWrap: { flexDirection: "row", alignItems: "center" },
  tail: { width: 15, height: 15, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }], marginRight: -9, borderRadius: 3 },
  counter: { backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 14 },
  counterText: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 16, color: colors.ink },
  promptCard: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  promptRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  numberBrand: { fontFamily: fonts.brand, fontSize: 18, lineHeight: 24, color: colors.ink },
  numberHeading: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 24, letterSpacing: -0.17, color: colors.ink },
  prompt: { flex: 1, fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.09, color: colors.ink },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 56, paddingLeft: 18, paddingRight: 16, gap: 12 },
  optionText: { flex: 1, fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.inkDeep },
});
