import { useRef, useState } from "react";
import { type TextInputInstance } from "react-native";
import { router } from "expo-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthTextInput } from "@/components/auth/AuthTextInput";
import { AuthFooter, EMAIL_PATTERN, FormMessage, GoogleButton, MIN_PASSWORD, OrDivider } from "@/components/auth/AuthBits";
import { Button } from "@/components/Button";
import { LockIcon, MailIcon, UserIcon } from "@/components/icons";
import { useAuthStore } from "@/store/useAuthStore";
import { goAfterAuth } from "@/lib/afterAuth";
import { colors } from "@/theme/tokens";

/**
 * Sign up. GUESS: the Step 4 spec was cut off before this screen and Figma has
 * no Signup frame, so it mirrors the Login layout with a name field added.
 */
export default function SignupRoute() {
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const emailValid = EMAIL_PATTERN.test(email.trim());
  const passwordValid = password.length >= MIN_PASSWORD;
  const canSubmit = name.trim().length > 1 && emailValid && passwordValid && busy == null;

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

  async function onSignup() {
    if (!canSubmit) return;
    setError(null);
    setBusy("email");
    try {
      const { needsVerification } = await signUpWithEmail(name, email, password);
      if (needsVerification) router.push({ pathname: "/(auth)/verify-otp", params: { email: email.trim(), mode: "signup" } });
      else void goAfterAuth();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthLayout
      title="Create Your Account"
      subtitle="Save your band plan and start practising"
      footer={<AuthFooter prompt="Already have an account?" action="Log in" onPress={() => router.replace("/(auth)/login")} />}
    >
      <GoogleButton onPress={onGoogle} loading={busy === "google"} label="Sign up with Google" />
      <OrDivider label="or sign up with email" />
      <AuthTextInput
        label="Full Name"
        icon={<UserIcon color={colors.textSubtle} />}
        placeholder="Your name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <AuthTextInput
        ref={emailRef}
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
        error={email.length > 4 && !emailValid ? "Enter a valid email address." : null}
      />
      <AuthTextInput
        ref={passwordRef}
        label="Password"
        icon={<LockIcon color={colors.textSubtle} />}
        placeholder={`At least ${MIN_PASSWORD} characters`}
        password
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={onSignup}
        error={password.length > 0 && !passwordValid ? `Use at least ${MIN_PASSWORD} characters.` : null}
      />
      <FormMessage message={error} />
      <Button label={busy === "email" ? "Creating account…" : "Create Account"} onPress={onSignup} disabled={!canSubmit} />
    </AuthLayout>
  );
}
