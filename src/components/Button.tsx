import { Pressable, Text, View } from "react-native";
import { colors, radius, typography } from "@/theme/tokens";

type Props = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  testID?: string;
  disabled?: boolean;
};

/**
 * Full-width pill CTA. The coloured "lip" under the pill (3px primary,
 * 2px secondary) mirrors the hard drop shadow in the Figma button and looks
 * the same on Android, where coloured shadows are not supported.
 */
export function Button({ label, onPress, variant = "primary", testID, disabled = false }: Props) {
  const isPrimary = variant === "primary";
  const lip = isPrimary ? 3 : 2;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={testID}
      className="w-full"
    >
      {({ pressed }) => (
        <View
          style={{
            borderRadius: radius.pill,
            backgroundColor: disabled ? (isPrimary ? "#9DB6F7" : colors.border) : isPrimary ? colors.primaryShadow : colors.track,
            paddingBottom: pressed ? 0 : lip,
            marginTop: pressed ? lip : 0,
          }}
        >
          <View
            className="items-center justify-center rounded-pill"
            style={{
              // Figma Button: primary 54px tall, secondary 58px with a 2px border.
              height: isPrimary ? 54 : 58,
              backgroundColor: disabled ? (isPrimary ? "#B5C9FF" : colors.chip) : isPrimary ? colors.primary : colors.surface,
              borderWidth: isPrimary ? 0 : 2,
              borderColor: colors.track,
            }}
          >
            <Text style={[typography.button, { color: isPrimary ? colors.white : colors.buttonInk }]}>{label}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}
