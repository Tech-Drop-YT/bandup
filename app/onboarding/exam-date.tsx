import { Tap } from "@/components/Tap";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { CalendarIcon } from "@/components/icons";
import { OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { Pill, Radio, Selectable, type ChipTone } from "@/components/onboarding/Selectable";
import { daysUntil, formatExamDate, fromIsoDate, toIsoDate, useOnboardingStore, type ExamPreset } from "@/store/useOnboardingStore";
import { colors, fonts, radius } from "@/theme/tokens";

const PRESETS: { id: ExamPreset; label: string; tag: string; tone: ChipTone }[] = [
  { id: "30d", label: "In 30 days", tag: "Fast track", tone: "yellow" },
  { id: "60d", label: "In 60 days", tag: "Recommended", tone: "green" },
  { id: "90d", label: "In 90 days", tag: "Steady pace", tone: "blue" },
  { id: "unbooked", label: "I haven’t booked yet", tag: "Flexible", tone: "gray" },
];

/** Students can book up to roughly a year out. */
const MAX_DAYS_AHEAD = 365;

export default function ExamDateStep() {
  const examDate = useOnboardingStore((s) => s.examDate);
  const examPreset = useOnboardingStore((s) => s.examPreset);
  const setExamPreset = useOnboardingStore((s) => s.setExamPreset);
  const setExamDate = useOnboardingStore((s) => s.setExamDate);
  const [showIosPicker, setShowIosPicker] = useState(false);

  const days = daysUntil(examDate);
  const today = new Date();
  const maxDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + MAX_DAYS_AHEAD);

  const openPicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: fromIsoDate(examDate),
        mode: "date",
        minimumDate: today,
        maximumDate: maxDate,
        onValueChange: (_event, date) => setExamDate(toIsoDate(date)),
      });
    } else {
      setShowIosPicker((v) => !v);
    }
  };

  return (
    <OnboardingLayout step={3} question="When is your IELTS exam?" onContinue={() => router.push("/onboarding/daily-goal")}>
      <Tap
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={`We'll plan for ${formatExamDate(examDate)}, ${days} days away. Tap to pick a different date.`}
        style={({ pressed }) => [styles.summary, { opacity: pressed ? 0.9 : 1 }]}
      >
        <View style={styles.summaryLeft}>
          <View style={styles.iconTile}>
            <CalendarIcon size={22} color="#FFFFFF" />
          </View>
          <View style={{ gap: 2 }}>
            <Text style={styles.summaryLabel}>We&apos;ll plan for</Text>
            <Text style={styles.summaryDate}>{formatExamDate(examDate)}</Text>
          </View>
        </View>
        <Pill label={`${days} ${days === 1 ? "day" : "days"}`} tone="orange" size="md" />
      </Tap>

      {showIosPicker && Platform.OS === "ios" ? (
        <View style={styles.iosPicker}>
          <DateTimePicker
            value={fromIsoDate(examDate)}
            mode="date"
            display="inline"
            minimumDate={today}
            maximumDate={maxDate}
            accentColor={colors.primary}
            onValueChange={(_event, date) => setExamDate(toIsoDate(date))}
          />
        </View>
      ) : null}

      <View style={{ gap: 16 }}>
        <Text style={styles.sectionLabel}>And Pick a preset timeline</Text>
        <View style={{ gap: 9 }}>
          {PRESETS.map((p) => {
            const isSelected = examPreset === p.id;
            return (
              <Selectable
                key={p.id}
                shape="pill"
                selected={isSelected}
                onPress={() => {
                  setExamPreset(p.id);
                  setShowIosPicker(false);
                }}
                accessibilityLabel={`${p.label}, ${p.tag}`}
                style={styles.row}
              >
                <View style={styles.rowLeft}>
                  <Text style={styles.rowLabel}>{p.label}</Text>
                  <Pill label={p.tag} tone={p.tone} />
                </View>
                <Radio selected={isSelected} />
              </Selectable>
            );
          })}
        </View>
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryLeft: { flexDirection: "row", alignItems: "center", gap: 14, flexShrink: 1 },
  iconTile: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  summaryLabel: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.textMuted },
  summaryDate: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.textPrimary },
  iosPicker: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 8, borderWidth: 1, borderColor: colors.border },
  sectionLabel: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, color: colors.textPrimary, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 15, paddingLeft: 18, paddingRight: 16 },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 },
  rowLabel: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.textPrimary },
});
