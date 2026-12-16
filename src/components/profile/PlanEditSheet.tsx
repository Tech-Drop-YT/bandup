import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { Critter } from "@/components/cast/Critter";
import { Tap } from "@/components/Tap";
import { saveStudyPlan, type ReplanResult } from "@/lib/studyPlan";
import { DAILY_MINUTES_STEP, MAX_DAILY_MINUTES, MIN_DAILY_MINUTES, type TargetBand } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

const BANDS: TargetBand[] = [6.0, 6.5, 7.0, 7.5, 8.0];
const MINUTE_PRESETS = [15, 30, 45, 60];

export type PlanField = "target" | "minutes";

/** What each target band roughly means, so the choice isn't just a number. */
const BAND_NOTE: Record<TargetBand, string> = {
  6: "Competent user. Common for college entry and many visas.",
  6.5: "A frequent university requirement.",
  7: "Good user. Most universities and many professional registrations.",
  7.5: "Very good. Competitive courses and some professions.",
  8: "Very good to expert. Top programmes and the highest visa points.",
};

/** Bottom sheet for editing the target band or the daily goal from Profile. */
export function PlanEditSheet({
  field,
  target,
  minutes,
  onClose,
  onSaved,
}: {
  field: PlanField | null;
  target: number;
  minutes: number;
  onClose: () => void;
  onSaved: (result: ReplanResult) => void;
}) {
  const insets = useSafeAreaInsets();
  const [band, setBand] = useState<TargetBand>(asBand(target));
  const [mins, setMins] = useState(minutes);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (field) {
      setBand(asBand(target));
      setMins(minutes);
    }
  }, [field, target, minutes]);

  const unchanged = field === "target" ? band === asBand(target) : mins === minutes;
  const save = async () => {
    if (!field) return;
    setSaving(true);
    const result = await saveStudyPlan(field === "target" ? { targetBand: band } : { dailyMinutes: mins });
    setSaving(false);
    if (result !== "failed") {
      onSaved(result);
      onClose();
    }
  };

  const step = (dir: 1 | -1) => setMins((m) => Math.min(MAX_DAILY_MINUTES, Math.max(MIN_DAILY_MINUTES, m + dir * DAILY_MINUTES_STEP)));

  return (
    <Modal visible={field != null} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.grip} />
        <View style={styles.head}>
          <Critter who="kilo" size={64} mood={field === "target" ? "wow" : "happy"} alive />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} accessibilityRole="header">
              {field === "target" ? "Your target band" : "Your daily goal"}
            </Text>
            <Text style={styles.sub}>{field === "target" ? "I'll aim your daily plan at the gap to this band." : "Short goals get two tasks a day, longer goals get three."}</Text>
          </View>
        </View>

        {field === "target" ? (
          <>
            <View style={styles.bands}>
              {BANDS.map((b) => {
                const on = b === band;
                return (
                  <View key={b} style={{ flex: 1 }}>
                    <Tap
                      onPress={() => setBand(b)}
                      style={[styles.band, on && styles.bandOn]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`Band ${b.toFixed(1)}`}
                    >
                      <Text style={[styles.bandText, on && styles.bandTextOn]}>{b.toFixed(1)}</Text>
                    </Tap>
                  </View>
                );
              })}
            </View>
            <Text style={styles.note}>{BAND_NOTE[band]}</Text>
          </>
        ) : (
          <>
            <View style={styles.stepper}>
              <Tap
                onPress={() => step(-1)}
                disabled={mins <= MIN_DAILY_MINUTES}
                style={[styles.stepBtn, mins <= MIN_DAILY_MINUTES && styles.stepOff]}
                accessibilityRole="button"
                accessibilityLabel="Fewer minutes"
              >
                <Text style={styles.stepSign}>−</Text>
              </Tap>
              <View style={{ alignItems: "center", minWidth: 120 }} accessible accessibilityLabel={`${mins} minutes a day`}>
                <Text style={styles.big}>{mins}</Text>
                <Text style={styles.unit}>min a day</Text>
              </View>
              <Tap
                onPress={() => step(1)}
                disabled={mins >= MAX_DAILY_MINUTES}
                style={[styles.stepBtn, mins >= MAX_DAILY_MINUTES && styles.stepOff]}
                accessibilityRole="button"
                accessibilityLabel="More minutes"
              >
                <Text style={styles.stepSign}>+</Text>
              </Tap>
            </View>
            <View style={styles.presets}>
              {MINUTE_PRESETS.map((p) => (
                <View key={p} style={{ flex: 1 }}>
                  <Tap onPress={() => setMins(p)} style={[styles.preset, p === mins && styles.bandOn]} accessibilityRole="button" accessibilityLabel={`${p} minutes`}>
                    <Text style={[styles.presetText, p === mins && styles.bandTextOn]}>{p} min</Text>
                  </Tap>
                </View>
              ))}
            </View>
          </>
        )}

        <Button label={saving ? "Saving…" : unchanged ? "Done" : "Save and update my plan"} disabled={saving} onPress={unchanged ? onClose : () => void save()} />
      </View>
    </Modal>
  );
}

function asBand(n: number): TargetBand {
  // Nearest band on the scale (a saved 5.5 shows as 6.0, not 7.0).
  return [...BANDS].sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0] as TargetBand;
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.45)",
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 18,
  },
  grip: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.track,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: {
    fontFamily: fonts.heading,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  sub: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  bands: { flexDirection: "row", gap: 8 },
  band: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.track,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  bandOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  bandText: { fontFamily: fonts.brand, fontSize: 20, color: colors.ink },
  bandTextOn: { color: colors.primary },
  note: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: "center",
    minHeight: 40,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  stepOff: { opacity: 0.4 },
  stepSign: {
    fontFamily: fonts.heading,
    fontSize: 28,
    lineHeight: 32,
    color: colors.primary,
  },
  big: {
    fontFamily: fonts.brand,
    fontSize: 48,
    lineHeight: 54,
    color: colors.ink,
  },
  unit: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.textSecondary,
  },
  presets: { flexDirection: "row", gap: 8 },
  preset: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.track,
    alignItems: "center",
    justifyContent: "center",
  },
  presetText: { fontFamily: fonts.heading, fontSize: 14, color: colors.ink },
});
