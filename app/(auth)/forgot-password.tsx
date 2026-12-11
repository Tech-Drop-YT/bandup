import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthTextInput } from "@/components/auth/AuthTextInput";
import { AuthFooter, EMAIL_PATTERN, FormMessage } from "@/components/auth/AuthBits";
import { Button } from "@/components/Button";
import { MailIcon } from "@/components/icons";
import { useAuthStore } from "@/store/useAuthStore";
import { colors } from "@/theme/tokens";

/**
 * Forgot password. GUESS: the spec was cut off before this screen. It emails a
 * 6-digit recovery code (needs {{ .Token }} in Supabase's "Reset Password"
 * email template) and continues to Verify Code.
 */
export default function ForgotPasswordRoute() {
  const params = useLocalSearchParams<{ email?: string }>();
  const sendPasswordResetCode = useAuthStore((s) => s.sendPasswordResetCode);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [email, setEmail] = useState(params.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const canSubmit = EMAIL_PATTERN.test(email.trim()) && !isLoading;

  async function onSend() {
    if (!canSubmit) return;
    setError(null);
    try {
      await sendPasswordResetCode(email);
      router.push({ pathname: "/(auth)/verify-otp", params: { email: email.trim(), mode: "recovery" } });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <AuthLayout
      title="Forgot Password?"
      subtitle="Enter your email and we’ll send you a 6-digit code to reset it"
      footer={<AuthFooter prompt="Remembered it?" action="Log in" onPress={() => router.replace("/(auth)/login")} />}
    >
      <AuthTextInput
        label="Email Address"
        icon={<MailIcon color={colors.textSubtle} />}
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={onSend}
        autoFocus={!params.email}
      />
      <FormMessage message={error} />
      <Button label={isLoading ? "Sending…" : "Send Code"} onPress={onSend} disabled={!canSubmit} />
    </AuthLayout>
  );
}
