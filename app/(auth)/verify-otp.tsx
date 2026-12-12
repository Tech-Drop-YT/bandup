import { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View, type TextInputInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthTextInput } from "@/components/auth/AuthTextInput";
import { FormMessage, MIN_PASSWORD } from "@/components/auth/AuthBits";
import { Button } from "@/components/Button";
import { LockIcon } from "@/components/icons";
import { useAuthStore } from "@/store/useAuthStore";
import { goAfterAuth } from "@/lib/afterAuth";
import { colors, fonts, radius } from "@/theme/tokens";

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

/**
 * Verify code. GUESS: the spec was cut off before this screen.
 * mode=signup confirms a new account; mode=recovery verifies a reset code and
 * then asks for a new password on the same screen.
 */
export default function VerifyOtpRoute() {
  const params = useLocalSearchParams<{ email?: string; mode?: string }>();
  const email = params.email ?? "";
  const mode = params.mode === "recovery" ? "recovery" : "signup";
  const verifyEmailCode = useAuthStore((s) => s.verifyEmailCode);
  const resendCode = useAuthStore((s) => s.resendCode);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const isLoading = useAuthStore((s) => s.isLoading);

  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"code" | "new-password">("code");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const inputRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function onVerify(value = code) {
    if (value.length !== CODE_LENGTH || isLoading) return;
    setError(null);
    setInfo(null);
    try {
      await verifyEmailCode(email, value, mode);
      if (mode === "recovery") setStage("new-password");
      else void goAfterAuth();
    } catch (e) {
      setError((e as Error).message);
      setCode("");
    }
  }

  async function onResend() {
    if (cooldown > 0) return;
    setError(null);
    try {
      await resendCode(email, mode);
      setInfo(`We sent a new code to ${email}.`);
      setCooldown(RESEND_SECONDS);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onSavePassword() {
    if (password.length < MIN_PASSWORD || isLoading) return;
    setError(null);
    try {
      await updatePassword(password);
      void goAfterAuth();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (stage === "new-password") {
    return (
      <AuthLayout title="Set a New Password" subtitle="Choose a password you haven’t used before">
        <AuthTextInput
          label="New Password"
          icon={<LockIcon color={colors.textSubtle} />}
          placeholder={`At least ${MIN_PASSWORD} characters`}
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
          textContentType="newPassword"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={onSavePassword}
        />
        <FormMessage message={error} />
        <Button label={isLoading ? "Saving…" : "Save Password"} onPress={onSavePassword} disabled={password.length < MIN_PASSWORD || isLoading} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Check Your Email" subtitle={`Enter the 6-digit code we sent to ${email || "your email"}`}>
      <Pressable onPress={() => inputRef.current?.focus()} accessibilityLabel="Verification code" style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 20 }}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const filled = i < code.length;
          const active = i === code.length;
          return (
            <View
              key={i}
              style={{
                width: 48,
                height: 56,
                borderRadius: radius.sm,
                borderWidth: active ? 1.5 : 1,
                borderColor: active ? colors.primary : filled ? colors.borderSelected : colors.track,
                backgroundColor: colors.sheet,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: fonts.brand, fontSize: 24, color: colors.textPrimary }}>{code[i] ?? ""}</Text>
            </View>
          );
        })}
      </Pressable>
      {/* One hidden input drives the six boxes, so paste and SMS/email autofill work. */}
      <TextInput
        ref={inputRef}
        value={code}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, "").slice(0, CODE_LENGTH);
          setCode(digits);
          if (digits.length === CODE_LENGTH) void onVerify(digits);
        }}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        autoFocus
        caretHidden
        style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
        testID="otp-input"
      />
      <FormMessage message={error} />
      <FormMessage message={info} tone="info" />
      <Button label={isLoading ? "Verifying…" : "Verify"} onPress={() => onVerify()} disabled={code.length !== CODE_LENGTH || isLoading} />
      <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 18 }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 15, color: colors.textMuted }}>Didn’t get it? </Text>
        <Pressable onPress={onResend} disabled={cooldown > 0} hitSlop={8} accessibilityRole="button">
          <Text style={{ fontFamily: fonts.bodySemibold, fontSize: 15, color: cooldown > 0 ? colors.textSubtle : colors.primary }}>
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
          </Text>
        </Pressable>
      </View>
    </AuthLayout>
  );
}
