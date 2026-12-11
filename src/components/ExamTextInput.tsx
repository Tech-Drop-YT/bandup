import { forwardRef } from "react";
import { Platform, TextInput, type TextInputInstance, type TextInputProps } from "react-native";
import { colors, fonts } from "@/theme/tokens";

/**
 * Text input for exam answers. Autocorrect, spell-check, autofill and keyboard
 * suggestions are all off so the student's own spelling and vocabulary are scored.
 * On Android, "visible-password" makes Gboard hide its predictive suggestion bar.
 */
export const ExamTextInput = forwardRef<TextInputInstance, TextInputProps>(function ExamTextInput({ style, multiline, ...props }, ref) {
  return (
    <TextInput
      ref={ref}
      autoCorrect={false}
      spellCheck={false}
      autoComplete="off"
      autoCapitalize="sentences"
      importantForAutofill="no"
      textContentType="none"
      keyboardType={Platform.OS === "android" ? "visible-password" : "default"}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      placeholderTextColor={colors.textSubtle}
      selectionColor={colors.primary}
      style={[{ fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.textPrimary }, style]}
      {...props}
    />
  );
});
