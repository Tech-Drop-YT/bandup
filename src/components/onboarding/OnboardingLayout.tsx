import { useEffect, useRef } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { ChevronLeft } from "@/components/icons";
import { KiloHead } from "@/components/mascot/KiloHead";
import { colors, fonts, spacing } from "@/theme/tokens";

export const ONBOARDING_STEPS = 5;

type Props = {
  /** 1-based step; drives the progress bar (step 1 = 20% ... step 5 = 100%). */
  step: number;
  /** Question shown in Kilo's speech bubble. Omit to hide the mascot row. */
  question?: string;
  children: React.ReactNode;
  /** Defaults to a single "Continue" button. Pass custom content to replace it. */
  footer?: React.ReactNode;
  ctaLabel?: string;
  onContinue?: () => void;
  /** Wrap the body in a ScrollView (true by default). */
  scroll?: boolean;
};

/** Shared shell for every onboarding step: progress header, Kilo question, sticky CTA. */
export function OnboardingLayout({ step, question, children, footer, ctaLabel = "Continue", onContinue, scroll = true }: Props) {
  const insets = useSafeAreaInsets();
  const percent = Math.round((step / ONBOARDING_STEPS) * 100);

  const progress = useRef(new Animated.Value(Math.max(0, step - 1) / ONBOARDING_STEPS)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: step / ONBOARDING_STEPS, duration: 450, useNativeDriver: false }).start();
  }, [progress, step]);

  const body = (
    <>
      {question ? <KiloQuestion question={question} /> : null}
      {children}
    </>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      {/* Progress header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          style={styles.back}
        >
          <ChevronLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
          <Animated.View
            style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
          />
        </View>
        <Text style={styles.percent}>{percent}%</Text>
      </View>

      {scroll ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, styles.body]}>{body}</View>
      )}

      {/* Sticky footer with a fade so scrolled content tucks under it */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(248,250,252,0)", colors.background]}
          style={styles.fade}
        />
        {footer ?? <Button label={ctaLabel} onPress={() => onContinue?.()} testID="onboarding-continue" />}
      </View>
    </View>
  );
}

/** Kilo on the left with the step question in a white speech bubble. */
export function KiloQuestion({ question }: { question: string }) {
  return (
    <View style={styles.questionRow}>
      <KiloHead width={63} />
      <View style={styles.bubbleWrap}>
        <View style={styles.bubbleTail} />
        <View style={styles.bubble}>
          <Text style={styles.question} accessibilityRole="header">
            {question}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  back: {
    width: 37,
    height: 37,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  track: { flex: 1, height: 8, borderRadius: 99, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: 8, borderRadius: 99, backgroundColor: colors.primary },
  percent: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.textSubtle, minWidth: 38, textAlign: "right" },
  body: { paddingHorizontal: 24, paddingBottom: 140, gap: 24 },
  questionRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  bubbleWrap: { flex: 1, flexDirection: "row", alignItems: "center" },
  bubbleTail: {
    width: 14,
    height: 14,
    backgroundColor: colors.surface,
    transform: [{ rotate: "45deg" }],
    marginRight: -8,
    borderRadius: 2,
  },
  bubble: {
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  question: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.textPrimary },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.gutter, paddingTop: spacing.md, gap: spacing.md },
  fade: { position: "absolute", left: 0, right: 0, top: -48, height: 60 },
});
