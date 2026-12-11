import { Pressable, Text, View } from "react-native";
import { colors, radius, typography } from "@/theme/tokens";

type Props = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  testID?: string;
};

/**
 * Full-width pill CTA. The coloured "lip" under the pill (3px primary,
 * 2px secondary) mirrors the hard drop shadow in the Figma button and looks
 * the same on Android, where coloured shadows are not supported.
 */
export function Button({ label, onPress, variant = "primary", testID }: Props) {
  const isPrimary = variant === "primary";
  const lip = isPrimary ? 3 : 2;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} className="w-full">
      {({ pressed }) => (
        <View
          style={{
            borderRadius: radius.pill,
            backgroundColor: isPrimary ? colors.primaryShadow : colors.border,
            paddingBottom: pressed ? 0 : lip,
            marginTop: pressed ? lip : 0,
          }}
        >
          <View
            className="items-center justify-center rounded-pill"
            style={{
              paddingVertical: 16,
              backgroundColor: isPrimary ? colors.primary : colors.surface,
              borderWidth: isPrimary ? 0 : 1.5,
              borderColor: colors.border,
            }}
          >
            <Text style={[typography.button, { color: isPrimary ? colors.white : colors.textPrimary }]}>{label}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}
