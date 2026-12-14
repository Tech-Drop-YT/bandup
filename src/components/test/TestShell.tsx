import { forwardRef, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft, CloseIcon } from "@/components/icons";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { colors, fonts, spacing } from "@/theme/tokens";

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = `${s % 60}`.padStart(2, "0");
  return h > 0 ? `${h}:${`${m}`.padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/**
 * Wall-clock countdown (keeps time even if JS timers are throttled). Calls onExpire once at 0.
 * `running` false pauses it before the section starts.
 */
export function useCountdown(seconds: number, onExpire: () => void, running = true) {
  const [left, setLeft] = useState(seconds);
  const endAt = useRef<number | null>(null);
  const fired = useRef(false);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    if (!running) return;
    if (endAt.current == null) endAt.current = Date.now() + seconds * 1000;
    const tick = () => {
      const rem = Math.max(0, (endAt.current! - Date.now()) / 1000);
      setLeft(rem);
      if (rem <= 0 && !fired.current) {
        fired.current = true;
        expire.current();
      }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [running, seconds]);

  return { left, elapsed: seconds - left };
}

/** Confirms leaving a test in progress. */
export function confirmLeave(onLeave: () => void, message = "Your answers in this test will be lost.") {
  if (Platform.OS === "web") {
    onLeave();
    return;
  }
  Alert.alert("Leave this test?", message, [
    { text: "Stay", style: "cancel" },
    { text: "Leave", style: "destructive", onPress: onLeave },
  ]);
}

type ShellProps = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  /** Seconds left; shows the timer pill (red under 60 s). */
  timeLeft?: number | null;
  /** 0-1 progress bar under the header. */
  progress?: number;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Content above the scroll view (e.g. the Listening player), stays fixed. */
  top?: React.ReactNode;
  close?: boolean;
  /** Space kept under the scroll content for the sticky footer. */
  footerSpace?: number;
  /** Let the body grow to the full screen height, so a child with flex: 1 can center itself. */
  fill?: boolean;
};

/**
 * Test screen frame: header (back, title, countdown), scrolling body and a sticky CTA.
 * While the keyboard is open the body is padded by the live keyboard height and the CTA is
 * tucked away, so the focused answer box always stays above the Android keyboard.
 */
export const TestShell = forwardRef<ScrollViewInstance, ShellProps>(function TestShell({ title, subtitle, onBack, timeLeft, progress, footer, children, top, close, footerSpace = 130, fill }, ref) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const typing = keyboard > 0;
  const urgent = timeLeft != null && timeLeft <= 60;
  // Android back button goes through the same confirm as the on-screen back arrow.
  const backRef = useRef(onBack);
  backRef.current = onBack;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={close ? "Close" : "Go back"} hitSlop={8} style={styles.back}>
          {close ? <CloseIcon size={18} color={colors.ink} /> : <ChevronLeft size={20} color={colors.ink} />}
        </Pressable>
        <View style={{ flex: 1, alignItems: "center", paddingHorizontal: 8 }}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {timeLeft != null ? (
          <View style={[styles.timer, urgent && { backgroundColor: "#FEE2E2" }]} accessible accessibilityLabel={`${fmtClock(timeLeft)} left`} accessibilityLiveRegion={urgent ? "polite" : "none"}>
            <View style={[styles.timerDot, { backgroundColor: urgent ? colors.live : colors.primary }]} />
            <Text style={[styles.timerText, urgent && { color: colors.error }]}>{fmtClock(timeLeft)}</Text>
          </View>
        ) : (
          <View style={{ width: 37 }} />
        )}
      </View>
      {progress != null ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.max(0.04, Math.min(1, progress)) * 100}%` }]} />
        </View>
      ) : null}
      {top}
      <ScrollView
        ref={ref}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.body, fill && { flexGrow: 1 }, { paddingBottom: typing ? keyboard + spacing.xxl : (footer ? footerSpace : 40) + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {footer && !typing ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <LinearGradient pointerEvents="none" colors={["rgba(242,245,250,0)", colors.sheet, colors.sheet]} locations={[0, 0.5, 1]} style={styles.fade} />
          {footer}
        </View>
      ) : null}
    </View>
  );
});

export function LoadingScreen({ label = "Loading test…" }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.subtitle}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  header: { height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 20 },
  back: { width: 37, height: 37, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.ink },
  subtitle: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  timer: { flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 11, borderRadius: 999, backgroundColor: colors.surface, minWidth: 74, justifyContent: "center" },
  timerDot: { width: 7, height: 7, borderRadius: 4 },
  timerText: { fontFamily: fonts.brand, fontSize: 15, lineHeight: 18, color: colors.ink, fontVariant: ["tabular-nums"] },
  track: { height: 6, marginHorizontal: 20, marginBottom: 10, borderRadius: 3, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  body: { paddingHorizontal: 20, paddingTop: 6, gap: 16 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.sheet, paddingHorizontal: 20, paddingTop: spacing.md, gap: spacing.sm },
  fade: { position: "absolute", left: 0, right: 0, top: -31, height: 43 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: colors.sheet },
});
