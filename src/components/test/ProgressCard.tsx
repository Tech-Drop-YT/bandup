import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Critter } from "@/components/cast/Critter";
import { colors, fonts } from "@/theme/tokens";

type Props = {
  title: string;
  steps: string[];
  /** Index of the step in progress (steps before it show as done). */
  current: number;
  /** Extra live line under the steps, e.g. "Still scoring… 12s". */
  detail?: string | null;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  onExit?: () => void;
  exitLabel?: string;
};

/** Branded waiting card: pulsing Kilo, step list and a #2F6BFF progress bar. Shows Retry on error. */
export function ProgressCard({ title, steps, current, detail, error, onRetry, retryLabel = "Try again", onExit, exitLabel = "Back to Practice" }: Props) {
  const insets = useSafeAreaInsets();
  const pulse = useSharedValue(1);
  const bar = useSharedValue(0);

  useEffect(() => {
    pulse.value = error ? withTiming(1) : withRepeat(withSequence(withTiming(1.08, { duration: 700, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) })), -1);
  }, [pulse, error]);
  useEffect(() => {
    bar.value = withTiming(Math.min(0.96, (Math.min(current, steps.length - 1) + 0.6) / steps.length), { duration: 900 });
  }, [bar, current, steps.length]);

  const kilo = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const fill = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <StatusBar style="dark" />
      <View style={styles.card}>
        <Animated.View style={[styles.kilo, kilo]}>
          <Critter who="kilo" size={110} mood={error ? "sad" : "think"} />
        </Animated.View>
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {error ? "Something went wrong" : title}
        </Text>
        {!error ? (
          <View style={styles.track} accessibilityRole="progressbar">
            <Animated.View style={[styles.fill, fill]} />
          </View>
        ) : null}
        <View style={{ gap: 10, alignSelf: "stretch" }}>
          {steps.map((s, i) => {
            const done = i < current;
            const active = i === current && !error;
            return (
              <View key={s} style={styles.step}>
                <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>{done ? <Text style={styles.tick}>✓</Text> : null}</View>
                <Text style={[styles.stepText, (done || active) && { color: colors.ink }, active && { fontFamily: fonts.heading }]}>{s}</Text>
              </View>
            );
          })}
        </View>
        {detail && !error ? <Text style={styles.detail}>{detail}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {error ? (
          <View style={{ alignSelf: "stretch", gap: 10, marginTop: 4 }}>
            {onRetry ? <Button label={retryLabel} onPress={onRetry} /> : null}
            {onExit ? <Button label={exitLabel} variant="secondary" onPress={onExit} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet, justifyContent: "center", paddingHorizontal: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: "center", gap: 16 },
  kilo: { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: colors.ink, textAlign: "center" },
  track: { alignSelf: "stretch", height: 8, borderRadius: 4, backgroundColor: colors.chip, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  step: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.track, alignItems: "center", justifyContent: "center" },
  dotDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotActive: { borderColor: colors.primary, borderWidth: 6 },
  tick: { color: colors.white, fontSize: 11, fontFamily: fonts.heading, lineHeight: 13 },
  stepText: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.textSubtle },
  detail: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary, textAlign: "center" },
  error: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.error, textAlign: "center" },
});

/** Moves through `steps` on a timer while a long call runs (the call itself has no progress). */
export function useStepTicker(running: boolean, count: number, everyMs = 6000) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!running) {
      setI(0);
      return;
    }
    const t = setInterval(() => setI((x) => Math.min(count - 1, x + 1)), everyMs);
    return () => clearInterval(t);
  }, [running, count, everyMs]);
  return i;
}
