import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { KiloHead } from "@/components/mascot/KiloHead";
import { Sparkle } from "@/components/Sparkle";
import { ChevronLeft } from "@/components/icons";
import { colors, fonts, radius, shadows } from "@/theme/tokens";

const HERO_HEIGHT = 212;
const KILO_WIDTH = 150;

type Props = {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Pinned under the form, e.g. "Don't have an account? Sign up". */
  footer?: ReactNode;
  onBack?: () => void;
};

/** Soft upward arrow from the Figma login hero. */
function UpArrow({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size * 1.1} viewBox="0 0 40 44">
      <Path d="M20 0 40 20H28v24H12V20H0L20 0Z" fill={color} />
    </Svg>
  );
}

/**
 * Shared shell for the auth screens (Figma "Login" 1:2090): light blue hero with
 * arrows and sparkles, white back button, Kilo peeking over a white sheet with
 * 32px top corners, and a scrolling form that stays clear of the keyboard.
 */
export function AuthLayout({ title, subtitle, children, footer, onBack }: Props) {
  const insets = useSafeAreaInsets();
  const heroHeight = HERO_HEIGHT + insets.top * 0.5;
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/welcome")));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.authHero }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <LinearGradient colors={[colors.authHeroDeep, colors.authHero]} style={{ height: heroHeight, overflow: "hidden" }}>
          <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
            <View style={{ position: "absolute", left: 18, top: heroHeight * 0.12 }}><Sparkle size={44} color="rgba(255,255,255,0.55)" /></View>
            <View style={{ position: "absolute", left: 172, top: heroHeight * 0.18 }}><Sparkle size={26} color="rgba(255,255,255,0.6)" /></View>
            <View style={{ position: "absolute", right: 34, top: heroHeight * 0.62 }}><Sparkle size={46} color="rgba(255,255,255,0.6)" /></View>
            <View style={{ position: "absolute", right: 98, top: heroHeight * 0.48 }}><Sparkle size={26} color="rgba(255,255,255,0.5)" /></View>
            <View style={{ position: "absolute", right: 30, top: heroHeight * 0.16 }}><UpArrow size={54} color="rgba(255,255,255,0.45)" /></View>
            <View style={{ position: "absolute", left: 84, top: heroHeight * 0.68 }}><UpArrow size={42} color="rgba(255,255,255,0.45)" /></View>
            <View style={{ position: "absolute", left: 2, top: heroHeight * 0.66, width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(255,255,255,0.35)" }} />
          </View>

          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={{
              position: "absolute",
              left: 20,
              top: insets.top + 12,
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.surface,
              alignItems: "center",
              justifyContent: "center",
              ...shadows.soft,
              shadowOpacity: 0.1,
            }}
          >
            <ChevronLeft size={20} color={colors.textPrimary} />
          </Pressable>

          {/* Kilo sits at the bottom of the hero; the sheet below overlaps his chin. */}
          <View pointerEvents="none" style={{ position: "absolute", bottom: -10, alignSelf: "center" }}>
            <KiloHead width={KILO_WIDTH} />
          </View>
        </LinearGradient>

        <View
          style={{
            flex: 1,
            marginTop: -(radius.sheet - 30),
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
            paddingHorizontal: 24,
            paddingTop: 28,
            paddingBottom: insets.bottom + 20,
          }}
        >
          <Text style={{ fontFamily: fonts.headingHeavy, fontSize: 28, lineHeight: 34, color: colors.textPrimary, textAlign: "center" }}>{title}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textMuted, textAlign: "center", marginTop: 6 }}>{subtitle}</Text>
          <View style={{ marginTop: 22 }}>{children}</View>
          <View style={{ flex: 1, minHeight: 24 }} />
          {footer}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
