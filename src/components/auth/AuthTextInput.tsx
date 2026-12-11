import { forwardRef, useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";
import { EyeIcon } from "@/components/icons";
import { colors, fonts } from "@/theme/tokens";

type Props = TextInputProps & {
  label: string;
  icon: ReactNode;
  /** Right-aligned link beside the label, e.g. "Forgot password?". */
  labelAction?: { label: string; onPress: () => void };
  /** Adds the show/hide eye and masks the text. */
  password?: boolean;
  error?: string | null;
};

/** Labelled auth field from the Figma login: tinted fill, leading icon, optional eye toggle. */
export const AuthTextInput = forwardRef<TextInputInstance, Props>(function AuthTextInput(
  { label, icon, labelAction, password = false, error, style, onFocus, onBlur, ...props },
  ref,
) {
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.error : focused ? colors.primary : colors.track;

  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.textBody }}>{label}</Text>
        {labelAction ? (
          <Pressable onPress={labelAction.onPress} hitSlop={8} accessibilityRole="link">
            <Text style={{ fontFamily: fonts.headingMedium, fontSize: 12, color: colors.primary }}>{labelAction.label}</Text>
          </Pressable>
        ) : null}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          height: 48,
          borderRadius: 14,
          borderWidth: 1,
          borderColor,
          backgroundColor: colors.sheet,
          paddingHorizontal: 14,
        }}
      >
        {icon}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.placeholder}
          secureTextEntry={password && hidden}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[{ flex: 1, marginLeft: 10, fontFamily: fonts.body, fontSize: 14, letterSpacing: -0.28, color: colors.textPrimary, paddingVertical: 0 }, style]}
          {...props}
        />
        {password ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
          >
            <EyeIcon off={!hidden} color={colors.textSubtle} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.error, marginTop: 6 }}>{error}</Text> : null}
    </View>
  );
});
