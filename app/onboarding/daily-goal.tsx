import { Pressable, StyleSheet, Text, View } from "react-native";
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
          <Pressable
            onPress={() => stepDailyMinutes(-1)}
            disabled={atMin}
            accessibilityRole="button"
            accessibilityLabel="Decrease daily goal by 5 minutes"
            style={({ pressed }) => [styles.stepBtn, styles.stepMinus, { opacity: atMin ? 0.4 : pressed ? 0.8 : 1 }]}
          >
            <MinusIcon size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={{ alignItems: "center" }} accessibilityLiveRegion="polite">
            <Text style={styles.minutes}>{dailyMinutes} mins</Text>
            <Text style={styles.perDay}>per day</Text>
          </View>
          <Pressable
            onPress={() => stepDailyMinutes(1)}
            disabled={atMax}
            accessibilityRole="button"
            accessibilityLabel="Increase daily goal by 5 minutes"
            style={({ pressed }) => [styles.stepBtn, styles.stepPlus, { opacity: atMax ? 0.4 : pressed ? 0.8 : 1 }]}
          >
            <PlusIcon size={20} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={styles.divider} />
        <Text style={styles.planSummary}>{dailyPlanSummary(dailyMinutes)}</Text>
      </View>

      <View style={{ gap: 9 }}>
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
            >
              <Text style={styles.rowLabel}>{p.label}</Text>
              <Text style={[styles.rowTag, isSelected && { color: colors.textPrimary }]}>{p.tag}</Text>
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

const styles = StyleSheet.create({
  stepperCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.border },
  stepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepBtn: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stepMinus: { backgroundColor: colors.chip },
  stepPlus: { backgroundColor: colors.primary },
  minutes: { fontFamily: fonts.headingHeavy, fontSize: 30, lineHeight: 36, color: colors.textPrimary },
  perDay: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.textMuted },
  divider: { height: 1, backgroundColor: colors.border },
  planSummary: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.textBody, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 16, paddingHorizontal: 18 },
  rowLabel: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.textPrimary },
  rowTag: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.textMuted },
  footnote: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: "center", paddingHorizontal: 8 },
});
