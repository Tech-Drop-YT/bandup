import { Text } from "react-native";
import { colors, typography } from "@/theme/tokens";

/** Lowercase "bandup" wordmark: "band" in white, "up" in warm yellow. */
export function Wordmark({ size = 40 }: { size?: number }) {
  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel="BandUp"
      style={[typography.wordmark, { fontSize: size, color: colors.white, letterSpacing: -size * 0.02 }]}
    >
      band<Text style={{ color: colors.accentYellow }}>up</Text>
    </Text>
  );
}
