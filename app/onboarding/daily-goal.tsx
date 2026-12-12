import { Tap } from "@/components/Tap";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { MinusIcon, PlusIcon } from "@/components/icons";
import { OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { Selectable } from "@/components/onboarding/Selectable";
import {
  MAX_DAILY_MINUTES,
  MIN_DAILY_MINUTES,
  dailyPlanSummary,
  totalPracticeHours,
  useOnboardingStore,
} from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

const PRESETS = [
  { minutes: 15, label: "15 min / day", tag: "Casual" },
  { minutes: 30, label: "30 min / day", tag: "Regular" },
  { minutes: 45, label: "45 min / day", tag: "Recommended" },
  { minutes: 60, label: "60+ min / day", tag: "Intense" },
] as const;

function presetFor(minutes: number) {
  if (minutes >= 60) return 60;
  return PRESETS.find((p) => p.minutes === minutes)?.minutes ?? null;
}

export default function DailyGoalStep() {
  const dailyMinutes = useOnboardingStore((s) => s.dailyMinutes);
  const examDate = useOnboardingStore((s) => s.examDate);
  const setDailyMinutes = useOnboardingStore((s) => s.setDailyMinutes);
  const stepDailyMinutes = useOnboardingStore((s) => s.stepDailyMinutes);

  const activePreset = presetFor(dailyMinutes);
  const hours = totalPracticeHours(dailyMinutes, examDate);
  const atMin = dailyMinutes <= MIN_DAILY_MINUTES;
  const atMax = dailyMinutes >= MAX_DAILY_MINUTES;

  return (
    <OnboardingLayout step={4} question="What's your daily IELTS study goal?" onContinue={() => router.push("/onboarding/notifications")}>
      <View style={styles.stepperCard}>
        <View style={styles.stepperRow}>
          <Tap
            onPress={() => stepDailyMinutes(-1)}
            disabled={atMin}
            accessibilityRole="button"
            accessibilityLabel="Decrease daily goal by 5 minutes"
            style={({ pressed }) => [styles.stepBtn, styles.stepMinus, { opacity: atMin ? 0.4 : pressed ? 0.8 : 1 }]}
          >
            <MinusIcon size={20} color={colors.inkDeep} />
          </Tap>
          <View style={{ alignItems: "center" }} accessibilityLiveRegion="polite">
            <Text style={styles.minutes}>{dailyMinutes} mins</Text>
            <Text style={styles.perDay}>per day</Text>
          </View>
          <Tap
            onPress={() => stepDailyMinutes(1)}
            disabled={atMax}
            accessibilityRole="button"
            accessibilityLabel="Increase daily goal by 5 minutes"
            style={({ pressed }) => [styles.stepBtn, styles.stepPlus, { opacity: atMax ? 0.4 : pressed ? 0.8 : 1 }]}
          >
            <PlusIcon size={20} color="#FFFFFF" />
          </Tap>
        </View>
        <View style={styles.divider} />
        <Text style={styles.planSummary}>{dailyPlanSummary(dailyMinutes)}</Text>
      </View>

      <View style={{ gap: 14, marginTop: -10 }}>
        {PRESETS.map((p) => {
          const isSelected = activePreset === p.minutes;
          return (
            <Selectable
              key={p.minutes}
              shape="pill"
              selected={isSelected}
              onPress={() => setDailyMinutes(p.minutes)}
              accessibilityLabel={`${p.label}, ${p.tag}`}
              style={styles.row}
              borderWidth={2}
              idleBorderColor={colors.chip}
            >
              <Text style={styles.rowLabel}>{p.label}</Text>
              <Text style={[styles.rowTag, isSelected && { color: colors.inkDeep }]}>{p.tag}</Text>
            </Selectable>
          );
        })}
      </View>

      <Text style={styles.footnote}>
        At {dailyMinutes} min/day, you&apos;ll cover ~{hours} hours of practice before your exam.
      </Text>
    </OnboardingLayout>
  );
}

/** Figma frame 1:1628. */
const styles = StyleSheet.create({
  stepperCard: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 22, paddingHorizontal: 20, gap: 18 },
  stepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepBtn: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  stepMinus: { backgroundColor: colors.sheet },
  stepPlus: { backgroundColor: colors.primary },
  minutes: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28, color: colors.inkDeep },
  perDay: { fontFamily: fonts.body, fontSize: 14, lineHeight: 17, color: colors.textSecondary, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.track },
  planSummary: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.textBody, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 54, paddingLeft: 18, paddingRight: 16 },
  rowLabel: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.inkDeep },
  rowTag: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textSecondary },
  footnote: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textSecondary, textAlign: "center", marginTop: 5 },
});
