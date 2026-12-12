import { useRef, useState } from "react";
import { type TextInputInstance } from "react-native";
import { router } from "expo-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthTextInput } from "@/components/auth/AuthTextInput";
import { AuthFooter, EMAIL_PATTERN, FormMessage, GoogleButton, OrDivider } from "@/components/auth/AuthBits";
import { Button } from "@/components/Button";
import { LockIcon, MailIcon } from "@/components/icons";
import { useAuthStore } from "@/store/useAuthStore";
import { goAfterAuth } from "@/lib/afterAuth";
import { colors } from "@/theme/tokens";

/** Login (Figma 1:2090). */
export default function LoginRoute() {
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const canSubmit = EMAIL_PATTERN.test(email.trim()) && password.length > 0 && !isLoading;

  async function onGoogle() {
    setError(null);
    setBusy("google");
    try {
      const { cancelled } = await signInWithGoogle();
      if (!cancelled) void goAfterAuth();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function onLogin() {
    if (!canSubmit) return;
    setError(null);
    setBusy("email");
    try {
      await signInWithEmail(email, password);
      void goAfterAuth();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthLayout
      title="Welcome Back"
      subtitle="Sign in to continue your IELTS prep"
      footer={<AuthFooter prompt="Don’t have an account?" action="Sign up" onPress={() => router.push("/(auth)/signup")} />}
    >
      <GoogleButton onPress={onGoogle} loading={busy === "google"} />
      <OrDivider label="or log in with email" />
      <AuthTextInput
        label="Email Address"
        icon={<MailIcon color={colors.textSubtle} />}
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        testID="login-email"
      />
      <AuthTextInput
        ref={passwordRef}
        label="Password"
        labelAction={{ label: "Forgot password?", onPress: () => router.push({ pathname: "/(auth)/forgot-password", params: { email } }) }}
        icon={<LockIcon color={colors.textSubtle} />}
        placeholder="Enter your password"
        password
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={onLogin}
        testID="login-password"
      />
      <FormMessage message={error} />
      <Button label={busy === "email" ? "Logging in…" : "Log In"} onPress={onLogin} disabled={!canSubmit} testID="login-submit" />
    </AuthLayout>
  );
}
