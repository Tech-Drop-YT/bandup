import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, SvgXml } from "react-native-svg";
import Animated, { Easing, FadeIn, FadeOut, runOnJS, useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Tap } from "@/components/Tap";
import { KiloHead } from "@/components/mascot/KiloHead";
import { TAB_BAR_SPACE } from "@/components/tabs/TabBar";
import { HOME_ICONS } from "@/components/tabs/tabIcons";
import { icon, type PathIcon } from "@/components/tabs/pathIcons";
import { MODULES, humanizeTag, latestBands, overallFrom, useDashboard, type Module, type RoadmapTask, type Weakness } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";
import { dayKeyFor, useRoadmapStore } from "@/store/useRoadmapStore";
import { daysToExam, fmtMinutes, phaseLine, useTodayRoadmap } from "@/lib/personalize";
import { openTest } from "@/components/test/TestRow";
import { openDrill } from "@/components/drill/FixItCard";
import { firstSample } from "@/content/practiceTests";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { ExamCountdownCard } from "@/components/home/ExamCountdownCard";
import { DoNowCard, type DoNow } from "@/components/home/DoNowCard";
import { StreakToast } from "@/components/home/StreakToast";
import { BadgeCelebration } from "@/components/badges/BadgeCelebration";
import { useBadges } from "@/lib/useBadges";
import { overallBand } from "@/lib/scoring";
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
  { title: "T/F/NG Drill", module: "reading", minutes: 10, testId: "sample-reading-microclimates", goal: "Improve True/False/Not Given Accuracy", focusReason: "The question type that costs most students the most marks", taskCount: 7 },
  { title: "Wing Tour", module: "listening", minutes: 8, testId: "sample-listening-riverside", goal: "Catch Details in a Guided Tour", focusReason: "Practise map and number questions from a museum tour", taskCount: 6 },
  { title: "Cue Card", module: "speaking", minutes: 12, testId: "sample-speaking-journeys", goal: "Speak for 2 Minutes Without Stopping", focusReason: "A full Part 1-3 interview with your AI examiner", taskCount: 3 },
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
const DIVIDER_Y = 196;
const FIRST_TASK_Y = 310;
/** +28px over the first version so nodes, labels and the track have room to breathe. */
const ROW_PITCH = 152;
const NODE = 88;
const LEFT_X = 117;
const RIGHT_X = 268;

/** Home: greeting, exam countdown, "Do this now" and the winding learning path. */
export default function HomeTab() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const local = useOnboardingStore();
  const localScores = useDiagnosticStore((s) => s.scores);
  const { roadmap, roadmapDone, weaknesses, attempts, mocks, tests: bankTests, loading, reload } = useDashboard();
  const dayKey = dayKeyFor(user?.id);
  const doneToday = useRoadmapStore((s) => s.done[dayKey]);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [pathTop, setPathTop] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  const target = profile?.target_band != null ? Number(profile.target_band) : local.targetBand;
  const examDate = profile ? profile.exam_date : local.examPreset === "unbooked" ? null : local.examDate;
  const streak = profile?.streak_count ?? 0;
  const name = profile?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";
  // Saved on the account (survives logout/login), or just taken on this phone.
  const diagnostic = (profile?.diagnostic_scores as Partial<Record<Module, number>> | null | undefined) ?? localScores ?? null;
  const firstName = (profile?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? "").trim().split(/\s+/)[0] ?? "";
  // Same as the Band Check result: the four skills, a skipped one counting as 0.
  const diagBands = diagnostic ? MODULES.map((m) => Number(diagnostic[m] ?? 0)) : [];
  const startBand = diagBands.some((b) => b > 0) ? overallBand(diagBands) : null;
  // Done when it's saved on the account, taken on this phone, or the student already has any test attempts.
  const checkDoneEarly = localScores != null || profile?.diagnostic_completed_at != null || attempts.length > 0;
  // Today's personalised plan: saved in daily_roadmap (or on the phone), generated once per day.
  // The plan follows the countdown: full mocks in the last two weeks, light review the day before.
  const daysLeft = daysToExam(examDate);
  const dailyMinutes = profile?.daily_minutes != null ? Number(profile.daily_minutes) : local.dailyMinutes;
  const inputs = { attempts, weaknesses, tests: bankTests, diagnostic, daysLeft, dailyMinutes, targetBand: target };
  const tasks = useTodayRoadmap(user?.id ?? null, roadmap, checkDoneEarly && !loading, inputs, DEFAULT_TASKS, roadmapDone).slice(0, 3);
  const phaseNote = checkDoneEarly ? phaseLine(daysLeft) : null;
  // Milestone badges: recorded (and celebrated once) after the account's numbers load.
  const badges = useBadges(user?.id ?? null, { attempts, mocks, streak, diagnosticDone: checkDoneEarly, target }, !loading && profile != null);
  // Saved on the account (survives logout/login), or just taken on this phone.
  const checkDone = checkDoneEarly;
  /** Still reading the account from Supabase: don't flash the Quick Band Check as unfinished. */
  const hydrating = !checkDone && user != null && (loading || profile == null);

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
  const nowBand = overallFrom(latestBands(attempts)) ?? startBand;
  const showPath = () => scrollRef.current?.scrollTo({ y: pathTop + DIVIDER_Y - 12, animated: true });
  const doNow = hydrating ? null : buildDoNow(nodes, weaknesses, streak, showPath);

  // ---- Live progression: pop the finished node, draw its track, run Kilo to the next node ----
  const activeIndex = nodes.findIndex((n) => n.state === "active");
  const doneCount = activeIndex < 0 ? nodes.length : activeIndex;
  const seen = useRoadmapStore((s) => s.seen[dayKey]);
  const markSeen = useRoadmapStore((s) => s.markSeen);
  const [run, setRun] = useState<{ from: number; to: number } | null>(null);
  const pop = useSharedValue(1);
  const draw = useSharedValue(0);
  const glide = useSharedValue(0);
  const hop = useSharedValue(0);

  const endRun = useCallback(() => {
    setRun(null);
    markSeen(dayKey, doneCount);
  }, [markSeen, dayKey, doneCount]);

  useFocusEffect(
    useCallback(() => {
      if (loading || run) return;
      // First visit after finishing only the Quick Band Check still gets the celebration.
      const prev = seen ?? (doneCount === 1 ? 0 : doneCount);
      if (doneCount > prev && doneCount >= 1 && doneCount < nodes.length) {
        const from = doneCount - 1;
        setRun({ from, to: doneCount });
        pop.value = withSequence(withTiming(0.86, { duration: 120 }), withSpring(1.14, { damping: 6 }), withTiming(1, { duration: 160 }));
        draw.value = 0;
        draw.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
        glide.value = 0;
        glide.value = withSequence(
          withTiming(0, { duration: 350 }),
          withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }, (finished) => {
            if (!finished) return;
            hop.value = withSequence(withTiming(-14, { duration: 140 }), withSpring(0, { damping: 5 }, (f) => {
              if (f) runOnJS(endRun)();
            }));
          }),
        );
      } else if (seen !== doneCount) {
        markSeen(dayKey, doneCount);
      }
    }, [loading, run, seen, doneCount, nodes.length, pop, draw, glide, hop, endRun, markSeen, dayKey]),
  );

  const runFrom = run ? centers[run.from] : null;
  const runTo = run ? centers[run.to] : null;
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      {/* Header: greeting | streak, avatar */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello} numberOfLines={1}>
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </Text>
          <Text style={styles.helloSub} numberOfLines={1}>
            {checkDone ? `Aiming for Band ${target.toFixed(1)}` : "Let's find your starting band"}
          </Text>
        </View>
        <View style={styles.pills}>
          <Pill xml={HOME_ICONS.flame} value={`${streak}`} label={`${streak} day streak`} />
          <Pressable onPress={() => router.navigate("/profile")} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={6}>
            <UserAvatar size={38} uri={profile?.avatar_url ?? null} name={name} />
          </Pressable>
        </View>
      </View>

      {!hydrating && user && profile ? <StreakToast streak={streak} top={insets.top + 6} userId={user.id} /> : null}
      {badges.fresh.length ? <BadgeCelebration badges={badges.fresh} onClose={badges.acknowledge} /> : null}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setOpen(null)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        <ExamCountdownCard examDate={examDate} target={target} startBand={startBand} nowBand={nowBand} />
        {doNow ? <DoNowCard item={doNow} /> : null}
        {phaseNote ? (
          <View style={styles.phase}>
            <View style={styles.phaseDot} />
            <Text style={styles.phaseText}>{phaseNote}</Text>
          </View>
        ) : null}

        {/* Winding path (a spinner while the account's progress loads, so it never flashes as reset) */}
        {hydrating ? (
          <View style={styles.pathLoading} accessibilityLabel="Loading your progress">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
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
          {runFrom && runTo ? <DrawnSegment from={runFrom} to={runTo} progress={draw} width={width} height={pathHeight} /> : null}

          {/* Section divider (its label hides the track behind it) */}
          <View style={[styles.divider, { top: DIVIDER_Y }]} pointerEvents="none">
            <View style={styles.rule} />
            <Text style={styles.dividerText}>Today&apos;s plan</Text>
            <View style={styles.rule} />
          </View>

          {nodes.map((node, i) => {
            const c = centers[i];
            const onPress = () => setOpen(open === i ? null : i);
            if (node.kind === "check") {
              return (
                <View key="check" style={[styles.checkWrap, { left: c.x - 100, top: c.y - 56 }]}>
                  <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel="Quick Band Check" hitSlop={4}>
                    <Animated.View style={run?.from === 0 ? popStyle : undefined}>
                      <CheckNode state={node.state} />
                    </Animated.View>
                  </Tap>
                  <Text style={styles.checkLabel}>Quick Band Check</Text>
                </View>
              );
            }
            const leftSide = i % 2 === 1;
            const title = node.kind === "task" ? node.task.title : "Your band report";
            const sub = node.kind === "task" ? node.task.kind === "mock" ? `All 4 skills · ${fmtMinutes(node.task.minutes)}` : `${node.task.kind === "drill" ? "Fix-it" : node.task.kind === "review" ? "Review" : MODULE_LABEL[node.task.module]} · ${node.task.minutes} min` : "Unlocks after stage 1";
            return (
              <View key={i}>
                <Tap
                  onPress={onPress}
                  accessibilityRole="button"
                  accessibilityLabel={`${title}, ${sub}${node.state === "locked" ? ", locked" : ""}`}
                  style={{ position: "absolute", left: c.x - NODE / 2, top: c.y - NODE / 2 }}
                >
                  <Animated.View style={run?.from === i ? popStyle : undefined}>
                    <RoundNode node={node} />
                  </Animated.View>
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
                {node.state === "active" && !run ? (
                  <View pointerEvents="none" style={{ position: "absolute", left: c.x + 14, top: c.y + 8 }}>
                    <KiloHead width={48} />
                  </View>
                ) : null}
              </View>
            );
          })}

          {/* Kilo + "Start here!" beside the Quick Band Check while it is the active step */}
          {runFrom && runTo ? <RunningKilo from={runFrom} to={runTo} glide={glide} hop={hop} /> : null}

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
        )}
      </ScrollView>
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Pt = { x: number; y: number };

/** Point on the same cubic curve the track uses between two nodes. */
function curvePoint(t: number, a: Pt, b: Pt): Pt {
  "worklet";
  const mid = (a.y + b.y) / 2;
  const u = 1 - t;
  const x = u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x;
  const y = u * u * u * a.y + 3 * u * u * t * mid + 3 * u * t * t * mid + t * t * t * b.y;
  return { x, y };
}

function curveLength(a: Pt, b: Pt): number {
  let len = 0;
  let prev = a;
  for (let i = 1; i <= 24; i++) {
    const p = curvePoint(i / 24, a, b);
    len += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  return len;
}

/** Solid blue stroke drawing itself over the dashed track from the finished node to the next. */
function DrawnSegment({ from, to, progress, width, height }: { from: Pt; to: Pt; progress: { value: number }; width: number; height: number }) {
  const len = curveLength(from, to);
  const mid = (from.y + to.y) / 2;
  const props = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - progress.value) }));
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <AnimatedPath
        d={`M${from.x} ${from.y} C${from.x} ${mid} ${to.x} ${mid} ${to.x} ${to.y}`}
        stroke={TRACK_DONE}
        strokeWidth={5}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${len} ${len}`}
        animatedProps={props}
      />
    </Svg>
  );
}

/** Kilo running along the track to the next node, then a little landing bounce. */
function RunningKilo({ from, to, glide, hop }: { from: Pt; to: Pt; glide: { value: number }; hop: { value: number } }) {
  const style = useAnimatedStyle(() => {
    const p = curvePoint(glide.value, from, to);
    // A small bob while running.
    const bob = Math.sin(glide.value * Math.PI * 6) * 4 * (glide.value > 0 && glide.value < 1 ? 1 : 0);
    return { transform: [{ translateX: p.x + 14 }, { translateY: p.y + 8 + bob + hop.value }, { rotate: `${(to.x - from.x > 0 ? 1 : -1) * 6 * Math.sin(glide.value * Math.PI)}deg` }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0 }, style]}>
      <KiloHead width={48} />
    </Animated.View>
  );
}

/** Opens a path task: a Fix-it lesson, the full mock, the Mistake Vault or the task's test. */
function openTask(task: RoadmapTask, index: number) {
  if (task.kind === "drill") openDrill({ source: "path", tag: task.skillTag, module: task.module, roadmap: index });
  else if (task.kind === "mock") router.push({ pathname: "/mock-exam/session", params: { roadmap: String(index) } });
  else if (task.kind === "review") router.push({ pathname: "/practice/vault", params: { roadmap: String(index) } });
  else openTest(task.module, task.testId ?? firstSample(task.module).id, index);
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Darker than the skill badges so a white icon keeps 3:1 contrast. */
const MODULE_TINT: Record<Module, string> = { listening: "#2F6BFF", reading: "#0B8A5E", writing: "#C2610A", speaking: "#7C5CFF" };

/** The single next step on today's path, and why it was picked. */
function buildDoNow(nodes: PathNode[], weaknesses: Weakness[], streak: number, showPath: () => void): DoNow {
  const i = nodes.findIndex((n) => n.state === "active");
  const node = i >= 0 ? nodes[i] : nodes[nodes.length - 1];
  if (node.kind === "check") {
    return {
      state: "next",
      kicker: "START HERE · 15 MIN",
      title: "Take your Quick Band Check",
      reason: "4 short tasks, one per skill. Your daily plan is built from the result.",
      iconName: "target",
      tint: colors.primary,
      cta: "Start",
      onPress: () => router.push("/diagnostic"),
    };
  }
  if (node.kind === "task") {
    const task = node.task;
    const weak = task.skillTag ? weaknesses.find((w) => w.skill_tag === task.skillTag) : undefined;
    return {
      state: "next",
      kicker: task.kind === "mock" ? `DO THIS TODAY · ABOUT ${fmtMinutes(task.minutes).toUpperCase()}` : `DO THIS NOW · ${task.minutes} MIN`,
      title: task.goal ?? task.title,
      reason: weak
        ? `${humanizeTag(weak.skill_tag)} is at ${Math.round(weak.accuracy_percent)}% for you. ${task.focusReason ?? ""}`.trim()
        : (task.focusReason ?? `${MODULE_LABEL[task.module]} practice picked for today.`),
      iconName: MODULE_ICON[task.module],
      tint: MODULE_TINT[task.module],
      cta: "Start",
      onPress: () => openTask(task, i - 1),
      secondary: { label: "Today's plan", onPress: showPath },
    };
  }
  const weak = weaknesses[0];
  return {
    state: "done",
    kicker: "TODAY'S PLAN IS DONE",
    title: streak > 1 ? `${streak}-day streak. Brilliant work.` : "Brilliant work today.",
    reason: weak ? `Got 5 more minutes? ${humanizeTag(weak.skill_tag)} is your weakest spot at ${Math.round(weak.accuracy_percent)}%.` : "A new plan is ready tomorrow. Extra practice is in the Practice tab.",
    iconName: "trophy",
    tint: GOLD,
    cta: weak ? "Fix my weak spot" : "Practice more",
    onPress: () => (weak ? openDrill({ source: "progress", tag: weak.skill_tag, module: weak.module }) : router.navigate("/practice")),
    secondary: { label: "Progress", onPress: () => router.navigate("/progress") },
  };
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
  let reason: string | null = null;
  if (node.kind === "check") {
    title = "Quick Band Check";
    sub = "4 tasks · 15 min";
    go = () => router.push("/diagnostic");
  } else if (node.kind === "task") {
    const task = node.task;
    // Inside the popover: the goal and why it matters for this student, not the short path label.
    title = task.goal ?? task.title;
    reason = task.focusReason ?? `${MODULE_LABEL[task.module]} practice picked for today`;
    sub =
      task.kind === "drill"
        ? `${task.taskCount ?? 8} bite-size exercises · ${task.minutes} min`
        : task.kind === "mock"
          ? `All 4 skills, timed · about ${fmtMinutes(task.minutes)}`
          : task.kind === "review"
            ? `Saved mistakes · ${task.minutes} min`
            : `${task.taskCount ?? 1} ${(task.taskCount ?? 1) === 1 ? "task" : "tasks"} · ${task.minutes} min`;
    // Opens the task's own test or Fix-it lesson; finishing it marks this node done on the path.
    go = () => openTask(task, taskIndex);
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
        {reason ? <Text style={styles.popReason}>{reason}</Text> : null}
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
  pathLoading: { height: 320, alignItems: "center", justifyContent: "center" },
  root: { flex: 1, backgroundColor: colors.sheet },
  header: { height: 60, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  hello: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 27, color: colors.ink },
  helloSub: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 17, color: colors.textSubtle },
  pills: { flexDirection: "row", alignItems: "center", gap: 10 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingLeft: 12, paddingRight: 14, borderRadius: 20, backgroundColor: colors.surface, ...shadow },
  pillText: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 18, color: colors.ink },
  avatarFallback: { backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  avatarInitial: { fontFamily: fonts.heading, color: colors.primary },


  phase: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 24, marginTop: 4, marginBottom: 4 },
  phaseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentYellow },
  phaseText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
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
  popReason: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.textBody },
  popSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  badges: { flexDirection: "row", gap: 8 },
  badge: { flex: 1, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
