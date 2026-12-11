import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { Button } from "@/components/Button";
import { KiloBadge } from "@/components/diagnostic/KiloBadge";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import type { SkillScores } from "@/lib/scoring";
import { colors, fonts, spacing, typography } from "@/theme/tokens";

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
  const [scores, setScores] = useState<SkillScores | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const t0 = useRef(Date.now());

  useEffect(() => {
    // Local evaluator for now; Step 4 swaps this for a Supabase Edge Function.
    setScores(computeScores());
    const tick = setInterval(() => setElapsed(Date.now() - t0.current), 150);
    const go = setTimeout(() => router.replace("/diagnostic/result"), DONE_AT + 700);
    return () => {
      clearInterval(tick);
      clearTimeout(go);
    };
  }, [computeScores]);

  const stateOf = (skill: Skill): RowState => {
    const [start, end] = TIMELINE[skill];
    if (elapsed >= end) return "done";
    if (elapsed >= start) return "checking";
    return "waiting";
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: 120 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <KiloBadge />
        <View style={styles.targetPill}>
          <Text style={styles.targetText}>Target: Band {targetBand.toFixed(1)}</Text>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={[typography.h1, styles.center]} accessibilityRole="header">
            Scoring your band...
          </Text>
          <Text style={[typography.bodySmall, styles.center, { color: colors.textMuted }]}>
            Our AI examiner is checking all 4 skills. This takes about 20 seconds and uses no credits.
          </Text>
        </View>
        <View style={{ gap: 10 }} accessibilityLiveRegion="polite">
          {ROWS.map((r) => {
            const state = stateOf(r.skill);
            const score = scores?.[r.skill] ?? 0;
            return (
              <View key={r.skill} style={[styles.row, state === "waiting" && { opacity: 0.55 }]}>
                <StatusIcon state={state} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{r.label}</Text>
                  {state === "checking" ? <Text style={styles.rowSub}>{r.checking}</Text> : null}
                </View>
                {state === "done" ? (
                  <Text style={styles.score}>
                    {score.toFixed(1)}
                    <Text style={styles.scoreMax}>/9.0</Text>
                  </Text>
                ) : state === "waiting" ? (
                  <Text style={styles.waiting}>Waiting</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button label={`Build my Band ${targetBand.toFixed(1)} plan`} onPress={() => {}} disabled />
      </View>
    </View>
  );
}

function StatusIcon({ state }: { state: RowState }) {
  if (state === "checking") return <ActivityIndicator size="small" color={colors.primary} style={{ width: 24, height: 24 }} />;
  if (state === "waiting")
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={10} stroke={colors.track} strokeWidth={2} fill="none" />
      </Svg>
    );
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={12} fill={colors.success} />
      <Path d="M7 12.5l3.2 3.2L17 9" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  body: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xxl, gap: spacing.lg },
  center: { textAlign: "center", color: colors.textPrimary },
  targetPill: { alignSelf: "center", backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, marginTop: -18 },
  targetText: { fontFamily: fonts.heading, fontSize: 13, color: colors.textPrimary },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.border },
  rowLabel: { fontFamily: fonts.heading, fontSize: 16, color: colors.textPrimary },
  rowSub: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  score: { fontFamily: fonts.heading, fontSize: 16, color: colors.textPrimary },
  scoreMax: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted },
  waiting: { fontFamily: fonts.body, fontSize: 13, color: colors.textSubtle },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.gutter, paddingTop: spacing.md, backgroundColor: colors.background },
});
