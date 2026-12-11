import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronLeft } from "@/components/icons";
import { colors, fonts, spacing } from "@/theme/tokens";

const LABELS = ["Listening", "Reading", "Writing", "Speaking"] as const;

type Props = {
  /** Index of the active stage (0-3). Stages before it are drawn as complete. */
  stage: number;
  /** 0-1 progress through the active stage. */
  activeProgress: number;
  onBack: () => void;
  onSkip?: () => void;
};

/** "Quick Band Check" title row with back / Skip and a 4-stage segmented progress bar. */
export function DiagnosticHeader({ stage, activeProgress, onBack, onSkip }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} style={styles.back}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Quick Band Check
        </Text>
        <Pressable
          onPress={onSkip}
          disabled={!onSkip}
          accessibilityRole="button"
          accessibilityLabel={`Skip ${LABELS[stage] ?? "stage"}. It will score 0.0.`}
          hitSlop={10}
          style={styles.skipWrap}
        >
          <Text style={[styles.skip, !onSkip && { opacity: 0.4 }]}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.segments} accessibilityRole="progressbar" accessibilityLabel={`Stage ${stage + 1} of 4: ${LABELS[stage] ?? ""}`}>
        {LABELS.map((label, i) => {
          const fill = i < stage ? 1 : i === stage ? Math.max(0.12, Math.min(1, activeProgress)) : 0;
          const active = i <= stage;
          return (
            <View key={label} style={styles.segment}>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${fill * 100}%` }]} />
              </View>
              <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: 14, paddingBottom: spacing.lg },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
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
  title: { fontFamily: fonts.heading, fontSize: 17, color: colors.textPrimary },
  skipWrap: { width: 37, alignItems: "flex-end" },
  skip: { fontFamily: fonts.heading, fontSize: 15, color: colors.textSubtle },
  segments: { flexDirection: "row", gap: 6 },
  segment: { flex: 1, gap: 6 },
  track: { height: 6, borderRadius: 99, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: 6, borderRadius: 99, backgroundColor: colors.primary },
  label: { fontFamily: fonts.body, fontSize: 12, color: colors.textSubtle, textAlign: "center" },
  labelActive: { fontFamily: fonts.bodyMedium, color: colors.textPrimary },
});
