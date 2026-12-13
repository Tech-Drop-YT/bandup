import { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { Tap } from "@/components/Tap";
import { ScoringHero, ScoringHeading } from "@/components/diagnostic/ScoringHero";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { overallBand, type SkillScores } from "@/lib/scoring";
import { useAuthStore } from "@/store/useAuthStore";
import Reanimated, { FadeIn, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { colors, fonts, typography } from "@/theme/tokens";

type RowState = "waiting" | "checking" | "done";
type Skill = "listening" | "reading" | "writing" | "speaking";

const ROWS: { skill: Skill; label: string; checking: string }[] = [
  { skill: "listening", label: "Listening", checking: "Marking your answers…" },
  { skill: "reading", label: "Reading", checking: "Marking your answers…" },
  { skill: "writing", label: "Writing", checking: "Checking grammar and vocabulary…" },
  { skill: "speaking", label: "Speaking", checking: "Checking fluency and pronunciation…" },
];

/** When each row starts checking and finishes, in ms from mount. */
const TIMELINE: Record<Skill, [number, number]> = {
  listening: [0, 700],
  reading: [700, 1400],
  writing: [1400, 3900],
  speaking: [3900, 6200],
};
const DONE_AT = 6200;

export default function ScoringRoute() {
  const insets = useSafeAreaInsets();
  const targetBand = useOnboardingStore((s) => s.targetBand);
  const computeScores = useDiagnosticStore((s) => s.computeScores);
  const isSignedIn = useAuthStore((s) => s.session != null);
  const [scores, setScores] = useState<SkillScores | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const t0 = useRef(Date.now());

  useEffect(() => {
    // Local evaluator for now; a Supabase Edge Function can replace computeScores later.
    setScores(computeScores());
    // Already signed in (retaking it from Home): save the new result to the account right away.
    if (useAuthStore.getState().session) void useAuthStore.getState().refreshProfile();
    const tick = setInterval(() => {
      const ms = Date.now() - t0.current;
      setElapsed(ms);
      if (ms >= DONE_AT) clearInterval(tick);
    }, 100);
    return () => clearInterval(tick);
  }, [computeScores]);

  const stateOf = (skill: Skill): RowState => {
    const [start, end] = TIMELINE[skill];
    if (elapsed >= end) return "done";
    if (elapsed >= start) return "checking";
    return "waiting";
  };

  const doneSkills = ROWS.filter((r) => stateOf(r.skill) === "done").map((r) => r.skill);
  const allDone = doneSkills.length === ROWS.length;
  // Pill shows the running band of the skills scored so far, then locks on the overall band.
  const liveBand =
    scores == null || doneSkills.length === 0
      ? null
      : allDone
        ? scores.overall
        : overallBand(doneSkills.map((k) => scores[k]));
  // Ring shows the running band as a share of the IELTS max (Band 4.5 fills half the ring).
  const MAX_BAND = 9.0;
  const progress = Math.min(1, Math.max(0, (liveBand ?? 0) / MAX_BAND));

  // Paywall (when PAYWALL_ENABLED) comes after sign-up via goAfterAuth, and ProGate guards the tabs.
  const toPlan = () => (isSignedIn ? router.replace("/home") : router.push("/(auth)/signup"));

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: 110 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <ScoringHero band={liveBand} progress={progress} />
        <Reanimated.View key={allDone ? "done" : "scoring"} entering={FadeIn.duration(350)} style={{ gap: 25 }}>
          <ScoringHeading
            target={targetBand}
            title={allDone && scores ? `Your starting band is ${scores.overall.toFixed(1)}` : "Scoring your band…"}
            subtitle={
              allDone
                ? "All 4 skills scored · Ready to build your personalized prep plan."
                : "Our AI examiner is checking all 4 skills. This takes about 20 seconds and uses no credits."
            }
          />
        </Reanimated.View>
        <View style={styles.rows} accessibilityLiveRegion="polite">
          {ROWS.map((r) => {
            const state = stateOf(r.skill);
            const score = scores?.[r.skill] ?? 0;
            return (
              <View key={r.skill} style={[styles.row, state === "waiting" && { opacity: 0.44 }]}>
                <View style={styles.rowLeft}>
                  <StatusIcon state={state} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.rowLabel}>{r.label}</Text>
                    {state === "checking" ? <Text style={styles.rowSub}>{r.checking}</Text> : null}
                  </View>
                </View>
                {state === "done" ? (
                  <Text style={styles.score}>
                    {score.toFixed(1)}
                    <Text style={styles.scoreMax}>/9.0</Text>
                  </Text>
                ) : state === "waiting" ? (
                  <View style={styles.waitingPill}>
                    <Text style={styles.waiting}>Waiting</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <PlanButton label={`Build my Band ${targetBand.toFixed(1)} plan`} enabled={allDone} onPress={toPlan} />
      </View>
    </View>
  );
}

const CTA_OFF = "#D8E4FF";
const CTA_OFF_TEXT = "#64748B";

/** The primary pill CTA, fading from the disabled colours to #2F6BFF when scoring finishes. */
function PlanButton({ label, enabled, onPress }: { label: string; enabled: boolean; onPress: () => void }) {
  const on = useSharedValue(enabled ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(enabled ? 1 : 0, { duration: 400 });
  }, [enabled, on]);
  const lipStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [CTA_OFF, colors.primaryShadow]),
    paddingBottom: 2 + on.value,
  }));
  const pillStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [CTA_OFF, colors.primary]),
  }));
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(on.value, [0, 1], [CTA_OFF_TEXT, "#FFFFFF"]),
  }));
  return (
    <Tap
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      testID="scoring-cta"
      style={({ pressed }) => ({ opacity: pressed && enabled ? 0.9 : 1 })}
    >
      <Reanimated.View style={[styles.ctaLip, lipStyle]}>
        <Reanimated.View style={[styles.ctaPill, pillStyle]}>
          <Reanimated.Text style={[typography.button, textStyle]}>{label}</Reanimated.Text>
        </Reanimated.View>
      </Reanimated.View>
    </Tap>
  );
}

/** Figma "Status / Checkbox & Progress" (26x26): done, checking (spinning arc), waiting. */
function StatusIcon({ state }: { state: RowState }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (state !== "checking") return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, state]);

  if (state === "checking")
    return (
      <View style={styles.icon}>
        <Svg width={26} height={26} viewBox="0 0 26 26" style={StyleSheet.absoluteFill}>
          <Circle cx={13} cy={13} r={10} stroke={colors.track} strokeWidth={2.4} fill="none" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}>
          <Svg width={26} height={26} viewBox="0 0 26 26">
            <Path d="M3 13A10 10 0 0 1 13 3" stroke={colors.primary} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
    );
  if (state === "waiting")
    return (
      <Svg width={26} height={26} viewBox="0 0 26 26">
        <Circle cx={13} cy={13} r={10} stroke={colors.track} strokeWidth={2.2} fill="none" />
      </Svg>
    );
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <Circle cx={13} cy={13} r={11} fill={colors.success} />
      <Path d="M8.6 13.2l2.9 2.9 5.9-5.9" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  body: { paddingTop: 20, gap: 24 },
  rows: { gap: 16, paddingHorizontal: 20 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 60,
    backgroundColor: colors.surface,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: colors.chip,
    paddingTop: 15,
    paddingBottom: 15,
    paddingLeft: 16,
    paddingRight: 18,
  },
  rowLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 26, height: 26 },
  rowLabel: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  rowSub: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.textSecondary },
  score: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.inkDeep },
  scoreMax: { color: colors.textSecondary },
  waitingPill: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 99 },
  waiting: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.chipInk },
  ctaLip: { borderRadius: 999 },
  ctaPill: { height: 54, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, backgroundColor: colors.sheet },
});
