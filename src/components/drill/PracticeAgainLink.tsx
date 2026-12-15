import { Pressable, StyleSheet, Text } from "react-native";
import { colors, fonts } from "@/theme/tokens";

/** Quiet text link at the end of a report, used when the footer's two buttons are Fix-it and Done. */
export function PracticeAgainLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={10} style={styles.wrap}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center", paddingVertical: 10 },
  text: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.primary, textDecorationLine: "underline" },
});
