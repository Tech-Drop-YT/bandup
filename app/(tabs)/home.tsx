import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { Tap } from "@/components/Tap";
import { KILO_SCORING_SVG } from "@/components/diagnostic/scoringArt";
import { HOME_ICONS } from "@/components/tabs/tabIcons";
import { useDashboard, type Module, type RoadmapTask } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

/** Home Kilo wears the yellow headband (Figma 1:2358). */
const KILO_HOME_SVG = KILO_SCORING_SVG.split("#2F6BFF").join("#FFCF3F");

const MODULE_LABEL: Record<Module, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
const MODULE_ICON: Record<Module, string> = {
  listening: HOME_ICONS.listening,
  reading: HOME_ICONS.reading,
  writing: HOME_ICONS.writing,
  speaking: HOME_ICONS.speaking,
};

/** Used until the daily roadmap for today exists in Supabase. */
const DEFAULT_TASKS: RoadmapTask[] = [
  { title: "T/F/Not Given drill", module: "reading", minutes: 5 },
  { title: "Riverside Wing tour", module: "listening", minutes: 10 },
  { title: "Part 2: Cue card", module: "speaking", minutes: 10 },
];

/** Zig-zag journey: Figma x of each row (in a 390 frame) and which side the coin sits on. */
const PATH_ROWS = [
  { x: 68, coinLeft: true },
  { x: 66, coinLeft: false },
  { x: 106, coinLeft: true },
];

/** Figma Home / B2: Journey (1:2280). */
export default function HomeTab() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const localTarget = useOnboardingStore((s) => s.targetBand);
  const { roadmap, loading, reload } = useDashboard();

  const target = profile?.target_band != null ? Number(profile.target_band) : localTarget;
  const streak = profile?.streak_count ?? 0;
  const credits = profile?.speaking_credits ?? 0;
  const tasks = (roadmap.length ? roadmap : DEFAULT_TASKS).slice(0, 3);
  const name = profile?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";
  const shift = (width - 390) / 2;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      {/* Stats row */}
      <View style={styles.stats}>
        <View style={styles.chips}>
          <StatChip icon={HOME_ICONS.flag} value={target.toFixed(1)} label={`Target band ${target.toFixed(1)}`} />
          <StatChip icon={HOME_ICONS.flame} value={`${streak}`} label={`${streak} day streak`} />
          <StatChip icon={HOME_ICONS.bolt} value={`${credits}`} label={`${credits} AI credits`} />
        </View>
        <Pressable onPress={() => router.navigate("/profile")} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={6}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarInitial}>{(name.trim()[0] ?? "B").toUpperCase()}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.path}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        {/* Kilo + tip (absolute in Figma) */}
        <View style={[styles.kiloGroup, { left: 20 }]} pointerEvents="none">
          <View style={styles.tip}>
            <Text style={styles.tipText}>Start here!</Text>
          </View>
          <View style={{ marginLeft: 3, marginTop: 6 }}>
            <SvgXml xml={KILO_HOME_SVG} width={90} height={72} />
          </View>
        </View>

        {/* Quick Band Check node */}
        <Pressable onPress={() => router.push("/diagnostic")} accessibilityRole="button" accessibilityLabel="Start the Quick Band Check" style={styles.hero}>
          <View style={styles.heroRing}>
            <SvgXml xml={HOME_ICONS.ring} width={112} height={112} style={StyleSheet.absoluteFill} />
            <View style={styles.nodeLip}>
              <LinearGradient colors={["#4A83FF", "#2457E6"]} style={styles.node}>
                <SvgXml xml={HOME_ICONS.star} width={34} height={34} />
              </LinearGradient>
            </View>
          </View>
          <Text style={styles.heroLabel}>Quick Band Check</Text>
        </Pressable>

        <View style={{ gap: 16, alignSelf: "stretch" }}>
          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text style={styles.dividerText}>Today Personalized Tasks</Text>
            <View style={styles.rule} />
          </View>

          <View style={styles.tasks}>
            {tasks.map((task, i) => {
              const row = PATH_ROWS[i];
              const label = (
                <View style={{ gap: 6 }}>
                  <Text style={styles.taskTitle}>{task.title}</Text>
                  <Text style={styles.taskSub}>
                    {MODULE_LABEL[task.module]} · {task.minutes} min
                  </Text>
                </View>
              );
              return (
                <Tap
                  key={`${task.title}-${i}`}
                  onPress={() => router.navigate({ pathname: "/practice", params: { module: task.module } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${task.title}, ${MODULE_LABEL[task.module]}, ${task.minutes} minutes`}
                  style={[styles.taskRow, { marginLeft: row.x - 20 + shift }]}
                >
                  {row.coinLeft ? <Coin icon={MODULE_ICON[task.module]} /> : null}
                  {label}
                  {row.coinLeft ? null : <Coin icon={MODULE_ICON[task.module]} />}
                </Tap>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function StatChip({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <View style={styles.chip} accessible accessibilityLabel={label}>
      <SvgXml xml={icon} width={16} height={16} />
      <Text style={styles.chipText}>{value}</Text>
    </View>
  );
}

function Coin({ icon }: { icon: string }) {
  return (
    <View style={styles.coinRing}>
      <View style={styles.coinLip}>
        <LinearGradient colors={["#FFFFFF", "#EEF2FA"]} style={styles.coin}>
          <SvgXml xml={icon} width={26} height={26} />
        </LinearGradient>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  stats: { height: 40, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chips: { flexDirection: "row", gap: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingLeft: 10, paddingRight: 12, borderRadius: 20, backgroundColor: colors.surface },
  chipText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.ink },
  avatar: { width: 38, height: 38, borderRadius: 19 },
  avatarFallback: { backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  avatarInitial: { fontFamily: fonts.heading, fontSize: 16, color: colors.primary },

  path: { paddingTop: 14, paddingHorizontal: 20, paddingBottom: 40, gap: 29, alignItems: "center" },
  kiloGroup: { position: "absolute", top: 19, width: 93 },
  tip: {
    alignSelf: "flex-start",
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    shadowColor: "#1A3A8F",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tipText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 12, color: colors.ink },

  hero: { alignItems: "center", gap: 9 },
  heroRing: { width: 112, height: 112 },
  nodeLip: { position: "absolute", left: 16, top: 16, width: 80, height: 84, borderRadius: 40, backgroundColor: colors.primaryShadow },
  node: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  heroLabel: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.inkDeep },

  divider: { flexDirection: "row", alignItems: "center", gap: 10, height: 20 },
  rule: { flex: 1, height: 1, backgroundColor: colors.track },
  dividerText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 12, letterSpacing: -0.24, color: colors.textSubtle },

  tasks: { gap: 32, marginHorizontal: -20 },
  taskRow: { flexDirection: "row", alignItems: "center", gap: 15, alignSelf: "flex-start" },
  taskTitle: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.inkDeep },
  taskSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textSubtle },

  coinRing: { width: 88, height: 88, borderRadius: 44, borderWidth: 3, borderColor: colors.track },
  coinLip: { position: "absolute", left: 7, top: 7, width: 68, height: 73, borderRadius: 34, backgroundColor: colors.track },
  coin: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
});
