import { useMemo, useRef, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, SvgXml } from "react-native-svg";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Tap } from "@/components/Tap";
import { KiloHead } from "@/components/mascot/KiloHead";
import { TAB_BAR_SPACE } from "@/components/tabs/TabBar";
import { HOME_ICONS } from "@/components/tabs/tabIcons";
import { icon, type PathIcon } from "@/components/tabs/pathIcons";
import { humanizeTag, useDashboard, type Module, type RoadmapTask, type Weakness } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";
import { todayKey, useRoadmapStore } from "@/store/useRoadmapStore";
import { openTest } from "@/components/test/TestRow";
import { firstSample } from "@/content/practiceTests";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { daysUntil, useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

const MODULE_LABEL: Record<Module, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
const SKILL_BADGES: { module: Module; color: string }[] = [
  { module: "listening", color: "#2F6BFF" },
  { module: "reading", color: "#12B886" },
  { module: "writing", color: "#FF8A00" },
  { module: "speaking", color: "#7C5CFF" },
];

/** Used until today's daily roadmap exists in Supabase. */
const DEFAULT_TASKS: RoadmapTask[] = [
  { title: "T/F/Not Given drill", module: "reading", minutes: 5, testId: "sample-reading-microclimates" },
  { title: "Riverside Wing tour", module: "listening", minutes: 10, testId: "sample-listening-riverside" },
  { title: "Part 2: Cue card", module: "speaking", minutes: 10, testId: "sample-speaking-journeys" },
];

const GOLD = "#F5B700";
const GOLD_LIP = "#D99A00";
const TRACK_DONE = colors.primary;
const TRACK_TODO = "#C9D6EE";

type NodeState = "done" | "active" | "locked";
type PathNode =
  | { kind: "check"; state: NodeState }
  | { kind: "task"; state: NodeState; task: RoadmapTask }
  | { kind: "trophy"; state: NodeState };

/** Path geometry, in px inside the path container (x scales with the screen width from a 390 design). */
const CHECK_Y = 76;
const DIVIDER_Y = 186;
const FIRST_TASK_Y = 286;
const ROW_PITCH = 124;
const NODE = 88;
const LEFT_X = 117;
const RIGHT_X = 268;

/** Home: header pills, Today's Focus banner and the winding learning path. */
export default function HomeTab() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const local = useOnboardingStore();
  const localScores = useDiagnosticStore((s) => s.scores);
  const { roadmap, roadmapDone, weaknesses, attempts, loading, reload } = useDashboard();
  const doneToday = useRoadmapStore((s) => s.done[todayKey()]);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [pathTop, setPathTop] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  const target = profile?.target_band != null ? Number(profile.target_band) : local.targetBand;
  const examDate = profile ? profile.exam_date : local.examPreset === "unbooked" ? null : local.examDate;
  const daysLeft = examDate ? daysUntil(examDate) : null;
  const streak = profile?.streak_count ?? 0;
  const name = profile?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";
  const tasks = (roadmap.length ? roadmap : DEFAULT_TASKS).slice(0, 3);
  // Saved on the account (survives logout/login), or just taken on this phone.
  const checkDone = localScores != null || profile?.diagnostic_completed_at != null || attempts.some((a) => a.mode === "diagnostic");

  // Node states: everything before the first unfinished step is done, that step is active, the rest locked.
  const nodes = useMemo<PathNode[]>(() => {
    // A task is done when Supabase's completed_count covers it or it was finished on this phone today.
    const doneFlags = [checkDone, ...tasks.map((_, i) => checkDone && (i < roadmapDone || (doneToday ?? []).includes(i))), false];
    const activeIndex = doneFlags.indexOf(false);
    const stateAt = (i: number): NodeState => (doneFlags[i] ? "done" : i === activeIndex ? "active" : "locked");
    return [
      { kind: "check", state: stateAt(0) },
      ...tasks.map((task, i) => ({ kind: "task" as const, state: stateAt(i + 1), task })),
      { kind: "trophy", state: stateAt(tasks.length + 1) },
    ];
  }, [checkDone, roadmapDone, tasks, doneToday]);

  const sx = (x: number) => (x * width) / 390;
  const centers = nodes.map((_, i) =>
    i === 0 ? { x: width / 2, y: CHECK_Y } : { x: sx(i % 2 === 1 ? LEFT_X : RIGHT_X), y: FIRST_TASK_Y + (i - 1) * ROW_PITCH },
  );
  const pathHeight = centers[centers.length - 1].y + NODE / 2 + 16;
  const focus = focusText(weaknesses, tasks, checkDone);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      {/* Header: exam countdown, target band | streak, avatar */}
      <View style={styles.header}>
        <View style={styles.pills}>
          <Pill
            xml={icon("calendar", colors.primary, 16, 2.2)}
            value={daysLeft != null ? `${daysLeft}d` : "–"}
            label={daysLeft != null ? `${daysLeft} days until your exam` : "Exam date not set"}
          />
          <Pill xml={icon("target", "#E5484D", 16, 2.2)} value={target.toFixed(1)} label={`Target band ${target.toFixed(1)}`} />
        </View>
        <View style={styles.pills}>
          <Pill xml={HOME_ICONS.flame} value={`${streak}`} label={`${streak} day streak`} />
          <Pressable onPress={() => router.navigate("/profile")} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={6}>
            <UserAvatar size={38} uri={profile?.avatar_url ?? null} name={name} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setOpen(null)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        {/* Today's Focus banner */}
        <View style={styles.bannerLip}>
          <View style={styles.banner}>
            <View style={styles.bannerText}>
              <Text style={styles.bannerLabel}>TODAY'S FOCUS</Text>
              <Text style={styles.bannerTitle} numberOfLines={2}>
                {focus}
              </Text>
            </View>
            <View style={styles.bannerRule} />
            <Tap
              onPress={() => scrollRef.current?.scrollTo({ y: pathTop + DIVIDER_Y - 12, animated: true })}
              accessibilityRole="button"
              accessibilityLabel="Show today's tasks"
              hitSlop={8}
              style={styles.bannerButton}
            >
              <SvgXml xml={icon("notebook", "#FFFFFF", 28, 2)} width={28} height={28} />
            </Tap>
          </View>
        </View>

        {/* Winding path */}
        <View style={{ width, height: pathHeight }} onLayout={(e) => setPathTop(e.nativeEvent.layout.y)}>
          <Svg width={width} height={pathHeight} style={StyleSheet.absoluteFill} pointerEvents="none">
            {centers.slice(1).map((to, i) => {
              const from = centers[i];
              const mid = (from.y + to.y) / 2;
              return (
                <Path
                  key={i}
                  d={`M${from.x} ${from.y} C${from.x} ${mid} ${to.x} ${mid} ${to.x} ${to.y}`}
                  stroke={nodes[i].state === "done" ? TRACK_DONE : TRACK_TODO}
                  strokeWidth={3}
                  strokeDasharray="6,6"
                  strokeLinecap="round"
                  fill="none"
                />
              );
            })}
          </Svg>

          {/* Section divider (its label hides the track behind it) */}
          <View style={[styles.divider, { top: DIVIDER_Y }]} pointerEvents="none">
            <View style={styles.rule} />
            <Text style={styles.dividerText}>Today Personalized Tasks</Text>
            <View style={styles.rule} />
          </View>

          {nodes.map((node, i) => {
            const c = centers[i];
            const onPress = () => setOpen(open === i ? null : i);
            if (node.kind === "check") {
              return (
                <View key="check" style={[styles.checkWrap, { left: c.x - 100, top: c.y - 56 }]}>
                  <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel="Quick Band Check" hitSlop={4}>
                    <CheckNode state={node.state} />
                  </Tap>
                  <Text style={styles.checkLabel}>Quick Band Check</Text>
                </View>
              );
            }
            const leftSide = i % 2 === 1;
            const title = node.kind === "task" ? node.task.title : "Your band report";
            const sub = node.kind === "task" ? `${MODULE_LABEL[node.task.module]} · ${node.task.minutes} min` : "Unlocks after stage 1";
            return (
              <View key={i}>
                <Tap
                  onPress={onPress}
                  accessibilityRole="button"
                  accessibilityLabel={`${title}, ${sub}${node.state === "locked" ? ", locked" : ""}`}
                  style={{ position: "absolute", left: c.x - NODE / 2, top: c.y - NODE / 2 }}
                >
                  <RoundNode node={node} />
                </Tap>
                <View
                  pointerEvents="none"
                  style={[
                    styles.nodeLabel,
                    { top: c.y - 22 },
                    leftSide ? { left: c.x + NODE / 2 + 15 } : { right: width - (c.x - NODE / 2 - 15) },
                  ]}
                >
                  <Text style={styles.taskTitle} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={styles.taskSub} numberOfLines={1}>
                    {sub}
                  </Text>
                </View>
                {node.state === "active" ? (
                  <View pointerEvents="none" style={{ position: "absolute", left: c.x + 14, top: c.y + 8 }}>
                    <KiloHead width={48} />
                  </View>
                ) : null}
              </View>
            );
          })}

          {/* Kilo + "Start here!" beside the Quick Band Check while it is the active step */}
          {nodes[0].state === "active" ? (
            <View style={[styles.kiloGroup, { left: Math.max(12, centers[0].x - 56 - 118) }]} pointerEvents="none">
              <View style={styles.tip}>
                <Text style={styles.tipText}>Start here!</Text>
              </View>
              <KiloHead width={92} />
            </View>
          ) : null}

          {open != null ? (
            <>
              <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(null)} accessibilityLabel="Close" />
              <Popover
                node={nodes[open]}
                taskIndex={open - 1}
                x={centers[open].x}
                top={centers[open].y + (open === 0 ? 56 + 30 : NODE / 2 + 12)}
                width={width}
                onClose={() => setOpen(null)}
              />
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

/** Today's focus line: top weaknesses when known, else today's first tasks. */
function focusText(weaknesses: Weakness[], tasks: RoadmapTask[], checkDone: boolean): string {
  if (!checkDone) return "Find your starting band in 15 minutes";
  const w = weaknesses.slice(0, 2).map((x) => humanizeTag(x.skill_tag));
  if (w.length === 2) return `${w[0]} & ${w[1]}`;
  if (w.length === 1) return `${MODULE_LABEL[weaknesses[0].module]}: ${w[0]}`;
  return tasks
    .slice(0, 2)
    .map((t) => `${MODULE_LABEL[t.module]} ${t.title.replace(/ (drill|tour)$/i, "")}`)
    .join(" & ");
}

function Pill({ xml, value, label }: { xml: string; value: string; label: string }) {
  return (
    <View style={styles.pill} accessible accessibilityLabel={label}>
      <SvgXml xml={xml} width={16} height={16} />
      <Text style={styles.pillText}>{value}</Text>
    </View>
  );
}

export function UserAvatar({ size = 38, uri, name }: { size?: number; uri: string | null; name: string }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={box} />;
  return (
    <View style={[box, styles.avatarFallback]}>
      <Text style={[styles.avatarInitial, { fontSize: size * 0.42 }]}>{(name.trim()[0] ?? "B").toUpperCase()}</Text>
    </View>
  );
}

/** Quick Band Check: 80px blue star node in a 112px ring (dashed while upcoming, solid when done). */
function CheckNode({ state }: { state: NodeState }) {
  return (
    <View style={styles.checkRing}>
      {state === "done" ? (
        <View style={[StyleSheet.absoluteFill, styles.checkSolidRing]} />
      ) : (
        <SvgXml xml={HOME_ICONS.ring} width={112} height={112} style={StyleSheet.absoluteFill} />
      )}
      <View style={styles.checkLip}>
        <LinearGradient colors={["#4A83FF", "#2457E6"]} style={styles.checkNode}>
          <SvgXml xml={HOME_ICONS.star} width={34} height={34} />
        </LinearGradient>
      </View>
    </View>
  );
}

const MODULE_ICON: Record<Module, PathIcon> = { listening: "listening", reading: "reading", writing: "writing", speaking: "speaking" };

/** Task and trophy nodes: 88px ring, 68px coin with a 5px lip. */
function RoundNode({ node }: { node: Exclude<PathNode, { kind: "check" }> }) {
  const trophy = node.kind === "trophy";
  const name: PathIcon = trophy ? "trophy" : MODULE_ICON[node.task.module];
  let ring: string, lip: string, fill: [string, string], iconColor: string;
  if (node.state === "done") {
    ring = trophy ? GOLD : colors.primary;
    lip = trophy ? GOLD_LIP : colors.primaryShadow;
    fill = trophy ? ["#FFD34D", GOLD] : ["#4A83FF", colors.primary];
    iconColor = "#FFFFFF";
  } else if (node.state === "active") {
    ring = trophy ? "#FCE3A0" : "#BFD2FF";
    lip = trophy ? GOLD_LIP : colors.primaryShadow;
    fill = trophy ? ["#FFE38A", "#F5C542"] : ["#4A83FF", colors.primary];
    iconColor = trophy ? "#8A5A00" : "#FFFFFF";
  } else {
    ring = trophy ? "#FBE9B7" : colors.track;
    lip = trophy ? "#F3DC9C" : colors.track;
    fill = trophy ? ["#FFF6D8", "#FBE7A8"] : ["#FFFFFF", "#EEF2FA"];
    iconColor = trophy ? "#C9A227" : colors.placeholder;
  }
  return (
    <View style={[styles.coinRing, { borderColor: ring }]}>
      <View style={[styles.coinLip, { backgroundColor: lip }]}>
        <LinearGradient colors={fill} style={styles.coin}>
          <SvgXml xml={icon(name, iconColor, 26, 2)} width={26} height={26} />
        </LinearGradient>
      </View>
    </View>
  );
}

/** Floating card under a tapped node, with an upward caret pointing at it. */
function Popover({ node, taskIndex, x, top, width, onClose }: { node: PathNode; taskIndex: number; x: number; top: number; width: number; onClose: () => void }) {
  const locked = node.state === "locked";
  let title: string, sub: string, go: () => void;
  if (node.kind === "check") {
    title = "Quick Band Check";
    sub = "4 tasks · 15 min";
    go = () => router.push("/diagnostic");
  } else if (node.kind === "task") {
    title = node.task.title;
    sub = `${MODULE_LABEL[node.task.module]} · ${node.task.minutes} min`;
    const task = node.task;
    // Opens the task's own test; finishing it marks this node done on the path.
    go = () => openTest(task.module, task.testId ?? firstSample(task.module).id, taskIndex);
  } else {
    title = "Your band report";
    sub = locked ? "Unlocks after stage 1" : "See how far you've come";
    go = () => router.navigate("/progress");
  }
  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={[styles.popWrap, { top }]}>
      <View style={[styles.caret, { left: Math.min(width - 48, Math.max(28, x - 20 - 8)) }]} />
      <View style={styles.pop}>
        <Text style={styles.popTitle}>{title}</Text>
        {node.kind === "check" ? (
          <View style={styles.badges}>
            {SKILL_BADGES.map((b) => (
              <View key={b.module} style={[styles.badge, { backgroundColor: b.color }]} accessibilityLabel={MODULE_LABEL[b.module]}>
                <SvgXml xml={icon(MODULE_ICON[b.module], "#FFFFFF", 16, 2)} width={16} height={16} />
              </View>
            ))}
          </View>
        ) : null}
        <Text style={[styles.popSub, node.kind === "check" && { textAlign: "center" }]}>{sub}</Text>
        <Button
          label={locked ? "Locked" : node.state === "done" && node.kind !== "trophy" ? "Practice again" : "Start"}
          disabled={locked}
          onPress={() => {
            onClose();
            go();
          }}
        />
      </View>
    </Animated.View>
  );
}

const shadow = {
  shadowColor: "#0F172A",
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  header: { height: 54, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pills: { flexDirection: "row", alignItems: "center", gap: 10 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingLeft: 12, paddingRight: 14, borderRadius: 20, backgroundColor: colors.surface, ...shadow },
  pillText: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 18, color: colors.ink },
  avatarFallback: { backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  avatarInitial: { fontFamily: fonts.heading, color: colors.primary },

  bannerLip: { marginHorizontal: 20, marginTop: 8, marginBottom: 6, borderRadius: 20, backgroundColor: colors.primaryShadow, paddingBottom: 4 },
  banner: { flexDirection: "row", alignItems: "stretch", borderRadius: 20, backgroundColor: colors.primary, overflow: "hidden" },
  bannerText: { flex: 1, paddingVertical: 16, paddingLeft: 18, paddingRight: 12, gap: 4 },
  bannerLabel: { fontFamily: fonts.heading, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: "rgba(255,255,255,0.8)" },
  bannerTitle: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: "#FFFFFF" },
  bannerRule: { width: 1, backgroundColor: "rgba(255,255,255,0.25)" },
  bannerButton: { width: 72, flex: 1, alignItems: "center", justifyContent: "center" },

  divider: { position: "absolute", left: 20, right: 20, flexDirection: "row", alignItems: "center", height: 20 },
  rule: { flex: 1, height: 1, backgroundColor: colors.track },
  dividerText: {
    fontFamily: fonts.headingMedium,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: -0.24,
    color: colors.textSubtle,
    backgroundColor: colors.sheet,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },

  checkWrap: { position: "absolute", width: 200, alignItems: "center", gap: 6 },
  checkRing: { width: 112, height: 112 },
  checkSolidRing: { borderRadius: 56, borderWidth: 7, borderColor: colors.primary, margin: 2 },
  checkLip: { position: "absolute", left: 16, top: 16, width: 80, height: 85, borderRadius: 40, backgroundColor: colors.primaryShadow },
  checkNode: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  checkLabel: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 18, color: colors.inkDeep, textAlign: "center", backgroundColor: colors.sheet, paddingHorizontal: 8, paddingVertical: 2 },

  kiloGroup: { position: "absolute", top: 14, width: 110, alignItems: "flex-start", gap: 6 },
  tip: { backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10, ...shadow },
  tipText: { fontFamily: fonts.headingMedium, fontSize: 13, lineHeight: 14, color: colors.ink },

  nodeLabel: { position: "absolute", gap: 4, maxWidth: 170 },
  taskTitle: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 18, color: colors.inkDeep },
  taskSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textSubtle },

  coinRing: { width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 3, borderColor: colors.track },
  coinLip: { position: "absolute", left: 7, top: 7, width: 68, height: 73, borderRadius: 34, backgroundColor: colors.track },
  coin: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },

  popWrap: { position: "absolute", left: 20, right: 20 },
  caret: { position: "absolute", top: -8, width: 16, height: 16, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }], borderRadius: 3, elevation: 10 },
  pop: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    shadowColor: "#0F172A",
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  popTitle: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 22, color: colors.ink },
  popSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  badges: { flexDirection: "row", gap: 8 },
  badge: { flex: 1, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
