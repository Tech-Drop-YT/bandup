import { Tap } from "@/components/Tap";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { GoogleLogo } from "@/components/icons";
import { colors, fonts, radius } from "@/theme/tokens";

/** Outlined "Continue with Google" pill. */
export function GoogleButton({ onPress, loading = false, label = "Continue with Google" }: { onPress: () => void; loading?: boolean; label?: string }) {
  return (
    <Tap
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        height: 52,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: colors.track,
        backgroundColor: pressed ? colors.inputFill : colors.surface,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          <GoogleLogo size={20} />
          <Text style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.textPrimary, marginLeft: 10 }}>{label}</Text>
        </>
      )}
    </Tap>
  );
}

/** Thin rule with centred caption, e.g. "or log in with email". */
export function OrDivider({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 18 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.track }} />
      <Text style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.textSubtle, marginHorizontal: 12 }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.track }} />
    </View>
  );
}

/** Red notice above the main button. */
export function FormMessage({ message, tone = "error" }: { message: string | null; tone?: "error" | "info" }) {
  if (!message) return null;
  const isError = tone === "error";
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        borderRadius: radius.sm,
        backgroundColor: isError ? "#FEF2F2" : colors.primaryTint,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginBottom: 14,
      }}
    >
      <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: isError ? colors.error : colors.primaryDark }}>{message}</Text>
    </View>
  );
}

/** "Don't have an account? Sign up" style footer. */
export function AuthFooter({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center" }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textMuted }}>{prompt} </Text>
      <Pressable onPress={onPress} hitSlop={8} accessibilityRole="link">
        <Text style={{ fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.primary }}>{action}</Text>
      </Pressable>
    </View>
  );
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD = 8;
