import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { Button } from "@/components/Button";
import { ScoringHero, ScoringHeading } from "@/components/diagnostic/ScoringHero";
import { scoreDiagnostic } from "@/lib/scoring";
import { useAuthStore } from "@/store/useAuthStore";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

/** Figma 1:1918 / 1:1932 / 1:1947 / 1:1962 skill icons (15x15, white). */
const ICON_LISTENING = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M1.875 8.75H3.75C4.08152 8.75 4.39946 8.8817 4.63388 9.11612C4.8683 9.35054 5 9.66848 5 10V11.875C5 12.2065 4.8683 12.5245 4.63388 12.7589C4.39946 12.9933 4.08152 13.125 3.75 13.125H3.125C2.79348 13.125 2.47554 12.9933 2.24112 12.7589C2.0067 12.5245 1.875 12.2065 1.875 11.875V7.5C1.875 6.00816 2.46763 4.57742 3.52252 3.52252C4.57742 2.46763 6.00816 1.875 7.5 1.875C8.99184 1.875 10.4226 2.46763 11.4775 3.52252C12.5324 4.57742 13.125 6.00816 13.125 7.5V11.875C13.125 12.2065 12.9933 12.5245 12.7589 12.7589C12.5245 12.9933 12.2065 13.125 11.875 13.125H11.25C10.9185 13.125 10.6005 12.9933 10.3661 12.7589C10.1317 12.5245 10 12.2065 10 11.875V10C10 9.66848 10.1317 9.35054 10.3661 9.11612C10.6005 8.8817 10.9185 8.75 11.25 8.75H13.125" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="white"/></svg>`;
const ICON_READING = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M7.5 4.375V13.125" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M1.875 11.25C1.70924 11.25 1.55027 11.1842 1.43306 11.0669C1.31585 10.9497 1.25 10.7908 1.25 10.625V2.5C1.25 2.33424 1.31585 2.17527 1.43306 2.05806C1.55027 1.94085 1.70924 1.875 1.875 1.875H5C5.66304 1.875 6.29893 2.13839 6.76777 2.60723C7.23661 3.07607 7.5 3.71196 7.5 4.375C7.5 3.71196 7.76339 3.07607 8.23223 2.60723C8.70107 2.13839 9.33696 1.875 10 1.875H13.125C13.2908 1.875 13.4497 1.94085 13.5669 2.05806C13.6842 2.17527 13.75 2.33424 13.75 2.5V10.625C13.75 10.7908 13.6842 10.9497 13.5669 11.0669C13.4497 11.1842 13.2908 11.25 13.125 11.25H9.375C8.87772 11.25 8.40081 11.4475 8.04917 11.7992C7.69754 12.1508 7.5 12.6277 7.5 13.125C7.5 12.6277 7.30246 12.1508 6.95083 11.7992C6.59919 11.4475 6.12228 11.25 5.625 11.25H1.875Z" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="white"/></svg>`;
const ICON_WRITING = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M13.2337 4.2575C13.5642 3.92714 13.7498 3.47904 13.7499 3.01179C13.7499 2.54453 13.5644 2.09638 13.234 1.76594C12.9037 1.4355 12.4556 1.24982 11.9883 1.24976C11.521 1.2497 11.0729 1.43527 10.7425 1.76563L2.40121 10.1088C2.2561 10.2534 2.14878 10.4316 2.08871 10.6275L1.26308 13.3475C1.24693 13.4016 1.24571 13.459 1.25955 13.5137C1.2734 13.5683 1.30178 13.6183 1.34171 13.6581C1.38163 13.698 1.4316 13.7263 1.48631 13.74C1.54102 13.7538 1.59843 13.7525 1.65246 13.7363L4.37308 12.9113C4.56882 12.8517 4.74694 12.7451 4.89183 12.6006L13.2337 4.2575Z" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M9.375 3.125L11.875 5.625" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke="white"/></svg>`;
const ICON_SPEAKING = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M7.5 1.25C7.00272 1.25 6.52581 1.44754 6.17417 1.79917C5.82254 2.15081 5.625 2.62772 5.625 3.125V7.5C5.625 7.99728 5.82254 8.47419 6.17417 8.82583C6.52581 9.17746 7.00272 9.375 7.5 9.375C7.99728 9.375 8.47419 9.17746 8.82583 8.82583C9.17746 8.47419 9.375 7.99728 9.375 7.5V3.125C9.375 2.62772 9.17746 2.15081 8.82583 1.79917C8.47419 1.44754 7.99728 1.25 7.5 1.25Z" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M11.875 6.25V7.5C11.875 8.66032 11.4141 9.77312 10.5936 10.5936C9.77312 11.4141 8.66032 11.875 7.5 11.875C6.33968 11.875 5.22688 11.4141 4.40641 10.5936C3.58594 9.77312 3.125 8.66032 3.125 7.5V6.25" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M7.5 11.875V13.75" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="white"/></svg>`;
const ICON_CLOSE = `<svg width="34" height="34" viewBox="0 0 34 34" fill="none"><path d="M21 13L13 21M13 13L21 21" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke="#0B1B4D"/></svg>`;

const SKILLS = [
  { key: "listening", label: "Listening", color: "#2F6BFF", icon: ICON_LISTENING },
  { key: "reading", label: "Reading", color: "#12B886", icon: ICON_READING },
  { key: "writing", label: "Writing", color: "#FF8A00", icon: ICON_WRITING },
  { key: "speaking", label: "Speaking", color: "#7C5CFF", icon: ICON_SPEAKING },
] as const;

/** Figma 1:1871 "Scoring · Band Result" (close button from its copy 1:1978). */
export default function ResultRoute() {
  const insets = useSafeAreaInsets();
  const targetBand = useOnboardingStore((s) => s.targetBand);
  const storedScores = useDiagnosticStore((s) => s.scores);
  // Normally set by the scoring screen; recompute (without writing state) on a direct visit.
  const scores = storedScores ?? scoreDiagnostic({ ...useDiagnosticStore.getState(), allowSimulatedSpeaking: __DEV__ });
  const overall = scores.overall;
  const isSignedIn = useAuthStore((s) => s.session != null);
  // The BandUp Pro paywall comes after sign-up now (src/lib/afterAuth.ts), not here.
  const toPlan = () => (isSignedIn ? router.replace("/home") : router.push("/(auth)/signup"));

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: 110 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <ScoringHero band={overall} progress={overall / 9} />
        <View style={{ gap: 25 }}>
          <ScoringHeading
            target={targetBand}
            title={`Your starting band is ${overall.toFixed(1)}`}
            subtitle={"All 4 skills scored · Ready to build your personalized prep plan."}
          />
          <View style={styles.grid}>
            {SKILLS.map(({ key, label, color, icon }) => {
              const score = scores[key];
              return (
                <View key={key} style={styles.card} accessible accessibilityLabel={`${label}: ${score.toFixed(1)} out of 9. Target ${targetBand.toFixed(1)}.`}>
                  <View style={{ gap: 12 }}>
                    <View style={styles.cardHeader}>
                      <View style={[styles.iconTile, { backgroundColor: color }]}>
                        <SvgXml xml={icon} width={15} height={15} />
                      </View>
                      <Text style={styles.skill}>{label}</Text>
                    </View>
                    <View style={styles.bandRow}>
                      <Text style={styles.score}>{score.toFixed(1)}</Text>
                      <Text style={styles.scoreMax}>/9.0</Text>
                    </View>
                  </View>
                  <View style={styles.progress}>
                    <View style={styles.track} />
                    <View style={[styles.fill, { width: `${Math.min(100, (score / 9) * 100)}%` }]} />
                    <View style={[styles.marker, { left: `${Math.min(100, (targetBand / 9) * 100)}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <Pressable
        onPress={toPlan}
        accessibilityRole="button"
        accessibilityLabel="Close"
        hitSlop={8}
        style={[styles.close, { top: insets.top + 11 }]}
      >
        <SvgXml xml={ICON_CLOSE} width={34} height={34} />
      </Pressable>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Button label={`Build my Band ${targetBand.toFixed(1)} plan`} onPress={toPlan} testID="result-cta" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  body: { paddingTop: 20, gap: 24 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 20 },
  card: { width: "48.2%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 20, padding: 14, gap: 8 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconTile: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  skill: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.textSecondary },
  bandRow: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  score: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28, color: colors.ink },
  scoreMax: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.placeholder },
  progress: { height: 10, justifyContent: "center" },
  track: { position: "absolute", left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: colors.chip },
  fill: { position: "absolute", left: 0, height: 6, borderRadius: 3, backgroundColor: colors.inkDeep },
  marker: { position: "absolute", top: 0, width: 3, height: 10, borderRadius: 1, marginLeft: -1, backgroundColor: colors.ink, borderRightWidth: 1, borderRightColor: "#FFFFFF" },
  close: { position: "absolute", left: 20, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, backgroundColor: colors.sheet },
});
