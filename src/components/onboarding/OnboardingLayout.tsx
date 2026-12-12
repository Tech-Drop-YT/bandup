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

export const ONBOARDING_STEPS = 4;

type Props = {
  /** 1-based step; drives the progress bar (step 1 = 25% ... step 4 = 100%). */
  step: number;
  /** Fixed progress (0-100) instead of the step-based one. */
  percentOverride?: number;
  /** Replaces the default back behaviour. */
  onBack?: () => void;
  /** Question shown in Kilo's speech bubble. Omit to hide the mascot row. */
  question?: string;
  children: React.ReactNode;
  /** Defaults to a single "Continue" button. Pass custom content to replace it. */
  footer?: React.ReactNode;
  ctaLabel?: string;
  onContinue?: () => void;
  /** Wrap the body in a ScrollView (true by default). */
  scroll?: boolean;
  /** Side padding of the body. Figma uses 24, and 20 on the target band list. */
  gutter?: number;
};

/** Shared shell for every onboarding step: progress header, Kilo question, sticky CTA. */
export function OnboardingLayout({ step, percentOverride, onBack, question, children, footer, ctaLabel = "Continue", onContinue, scroll = true, gutter = 24 }: Props) {
  const insets = useSafeAreaInsets();
  const fraction = percentOverride != null ? percentOverride / 100 : step / ONBOARDING_STEPS;
  const percent = Math.round(fraction * 100);

  const progress = useRef(new Animated.Value(percentOverride != null ? fraction : Math.max(0, step - 1) / ONBOARDING_STEPS)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: fraction, duration: 450, useNativeDriver: false }).start();
  }, [progress, fraction]);

  const body = (
    <>
      {/* The question row is 342 wide in every Figma frame, even when the body gutter is 20. */}
      {question ? (
        <View style={{ marginHorizontal: 24 - gutter }}>
          <KiloQuestion question={question} />
        </View>
      ) : null}
      {children}
    </>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      {/* Progress header */}
      <View style={styles.header}>
        <Pressable
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/welcome")))}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          style={styles.back}
        >
          <ChevronLeft size={20} color={colors.ink} />
        </Pressable>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
          <Animated.View
            style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
          />
        </View>
        <Text style={styles.percent}>{percent}%</Text>
      </View>

      {scroll ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.body, { paddingHorizontal: gutter }]} showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, styles.body, { paddingHorizontal: gutter }]}>{body}</View>
      )}

      {/* Sticky footer with a fade so scrolled content tucks under it */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(242,245,250,0)", colors.sheet, colors.sheet]}
          locations={[0, 0.64, 1]}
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
  // Figma onboarding frames (1:1303, 1:1400, 1:1628).
  root: { flex: 1, backgroundColor: colors.sheet },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  back: {
    width: 37,
    height: 37,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  track: { flex: 1, height: 8, borderRadius: 99, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: 8, borderRadius: 99, backgroundColor: colors.primary },
  percent: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.textSubtle, minWidth: 31, textAlign: "right" },
  body: { paddingBottom: 140, gap: 24 },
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
  question: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: spacing.md, gap: spacing.md },
  // Figma: 57px fade above the button.
  fade: { position: "absolute", left: 0, right: 0, top: -45, height: 57 },
});
