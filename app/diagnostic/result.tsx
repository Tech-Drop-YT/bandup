import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";
import { Button } from "@/components/Button";
import { BookIcon } from "@/components/icons";
import { KiloBadge } from "@/components/diagnostic/KiloBadge";
import { scoreDiagnostic } from "@/lib/scoring";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts, spacing, typography } from "@/theme/tokens";

type IconProps = { color: string };

const SKILLS = [
  { key: "listening", label: "Listening", color: "#2F6BFF", Icon: HeadphonesIcon },
  { key: "reading", label: "Reading", color: "#10B981", Icon: ({ color }: IconProps) => <BookIcon size={16} color={color} /> },
  { key: "writing", label: "Writing", color: "#F59E0B", Icon: PencilIcon },
  { key: "speaking", label: "Speaking", color: "#8B5CF6", Icon: MicIcon },
] as const;

export default function ResultRoute() {
  const insets = useSafeAreaInsets();
  const targetBand = useOnboardingStore((s) => s.targetBand);
  const storedScores = useDiagnosticStore((s) => s.scores);
  // Normally set by the scoring screen; recompute (without writing state) on a direct visit.
  const scores = storedScores ?? scoreDiagnostic({ ...useDiagnosticStore.getState(), allowSimulatedSpeaking: __DEV__ });
  const overall = scores.overall;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: 120 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <View>
          <KiloBadge progress={overall / 9} />
          <View style={styles.bandPill} accessibilityLabel={`Overall band ${overall.toFixed(1)}`}>
            <Text style={styles.bandPillText}>{overall.toFixed(1)}</Text>
          </View>
        </View>
        <View style={styles.targetPill}>
          <Text style={styles.targetText}>Target: Band {targetBand.toFixed(1)}</Text>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={[typography.h1, styles.center]} accessibilityRole="header">
            Your starting band is {overall.toFixed(1)}
          </Text>
          <Text style={[typography.bodySmall, styles.center, { color: colors.textMuted }]}>
            All 4 skills scored {"·"} Ready to build your personalized prep plan.
          </Text>
        </View>

        <View style={styles.grid}>
          {SKILLS.map(({ key, label, color, Icon }) => {
            const score = scores[key];
            return (
              <View key={key} style={styles.card} accessible accessibilityLabel={`${label}: ${score.toFixed(1)} out of 9`}>
                <View style={styles.cardTop}>
                  <View style={[styles.iconTile, { backgroundColor: color }]}>
                    <Icon color="#FFFFFF" />
                  </View>
                  <Text style={styles.skill}>{label}</Text>
                </View>
                <Text style={styles.score}>
                  {score.toFixed(1)}
                  <Text style={styles.scoreMax}> /9.0</Text>
                </Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${(score / 9) * 100}%`, backgroundColor: color }]} />
                  <View style={[styles.marker, { left: `${(targetBand / 9) * 100}%` }]} />
                </View>
              </View>
            );
          })}
        </View>
        <Text style={styles.legend}>The dark tick on each bar marks your Band {targetBand.toFixed(1)} target.</Text>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button label={`Build my Band ${targetBand.toFixed(1)} plan`} onPress={() => router.push("/paywall")} testID="result-cta" />
      </View>
    </View>
  );
}

function HeadphonesIcon({ color }: IconProps) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path d="M4 15v-3a8 8 0 0 1 16 0v3" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Rect x="3" y="14" width="5" height="7" rx="2" fill={color} />
      <Rect x="16" y="14" width="5" height="7" rx="2" fill={color} />
    </Svg>
  );
}

function PencilIcon({ color }: IconProps) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.5 4 20Z" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
    </Svg>
  );
}

function MicIcon({ color }: IconProps) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Rect x="9" y="3" width="6" height="11" rx="3" stroke={color} strokeWidth={2.2} />
      <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  body: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xxl, gap: spacing.lg },
  center: { textAlign: "center", color: colors.textPrimary },
  bandPill: { position: "absolute", bottom: -6, alignSelf: "center", backgroundColor: colors.textPrimary, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 16, borderWidth: 3, borderColor: colors.background },
  bandPillText: { fontFamily: fonts.brand, fontSize: 20, color: "#FFFFFF" },
  targetPill: { alignSelf: "center", backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, marginTop: 4 },
  targetText: { fontFamily: fonts.heading, fontSize: 13, color: colors.textPrimary },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: { flexBasis: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 20, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconTile: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  skill: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textBody },
  score: { fontFamily: fonts.brand, fontSize: 26, color: colors.textPrimary },
  scoreMax: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.chip, justifyContent: "center" },
  fill: { position: "absolute", left: 0, height: 6, borderRadius: 3 },
  marker: { position: "absolute", width: 2.5, height: 12, borderRadius: 1, backgroundColor: colors.textPrimary, marginLeft: -1 },
  legend: { fontFamily: fonts.body, fontSize: 12, color: colors.textSubtle, textAlign: "center" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.gutter, paddingTop: spacing.md, backgroundColor: colors.background },
});
