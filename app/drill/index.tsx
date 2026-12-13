import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, SlideInDown, ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { CloseIcon, HeartIcon } from "@/components/icons";
import { KiloHead } from "@/components/mascot/KiloHead";
import { finishRoadmap } from "@/components/test/screenBits";
import { BuildView, ChooseView, GapView, HearButton, SAY_PASS, SayView, TapFixView, bankFor, type SayValue, type TapFixValue } from "@/components/drill/DrillExercises";
import { buildMatches, shuffle } from "@/lib/drills/generate";
import { buildLesson, finishLesson, lessonXp } from "@/lib/drills/lesson";
import type { DrillSource, Exercise, Lesson } from "@/lib/drills/types";
import { MODULES, type Module } from "@/lib/dashboard";
import { colors, fonts, radius } from "@/theme/tokens";

const LIVES = 3;
const PRAISE = ["Nice!", "Spot on!", "Great fix!", "That's Band 8 thinking!", "Exactly right!", "Well done!"];

type Answer = { choice: number | null; tapFix: TapFixValue; built: number[]; say: SayValue };
const EMPTY: Answer = { choice: null, tapFix: { tapped: null, fix: null }, built: [], say: { stage: "idle" } };

type Phase = "loading" | "intro" | "play" | "out" | "done";
type Feedback = { correct: boolean; title: string; detail?: string; answerText?: string; skipped?: boolean };

function answerTextFor(ex: Exercise): string {
  switch (ex.kind) {
    case "choose":
    case "gap":
      return ex.options[ex.answer];
    case "tap_fix":
      return `${ex.tokens[ex.wrongIndex]} → ${ex.options[ex.answer]}`;
    case "build":
      return ex.answer.join(" ");
    case "say":
      return ex.sentence;
  }
}

/** The fixed sentence to read aloud after an answer, when there is one. */
function spokenFor(ex: Exercise): string | null {
  if (ex.kind === "build") return ex.answer.join(" ");
  if (ex.kind === "gap") return `${ex.before} ${ex.options[ex.answer]}${/^[.,;:!?]/.test(ex.after) ? "" : " "}${ex.after}`.trim();
  if (ex.kind === "tap_fix") return ex.tokens.map((t, i) => (i === ex.wrongIndex ? ex.options[ex.answer] : t)).join(" ");
  if (ex.kind === "choose" && !ex.question) return ex.options[ex.answer];
  return null;
}

/** Fix-it drill: a short lesson of bite-size exercises on one mistake pattern. */
export default function DrillScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tag?: string; module?: string; attempt?: string; source?: string; roadmap?: string }>();
  const source: DrillSource = (["path", "report", "vault", "progress"].includes(params.source ?? "") ? params.source : "vault") as DrillSource;

  const [phase, setPhase] = useState<Phase>("loading");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [queue, setQueue] = useState<Exercise[]>([]);
  const [pos, setPos] = useState(0);
  const [answer, setAnswer] = useState<Answer>(EMPTY);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [lives, setLives] = useState(LIVES);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [solved, setSolved] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<{ xp: number; firstTry: number; mistakes: number; seconds: number; streak?: number; saved: boolean } | null>(null);

  const firstTry = useRef(new Set<string>());
  const missed = useRef(new Set<string>());
  const skipped = useRef(new Set<string>());
  const mistakes = useRef(0);
  const startedAt = useRef(Date.now());

  const load = useCallback(async () => {
    setPhase("loading");
    const mod = MODULES.includes(params.module as Module) ? (params.module as Module) : null;
    const l = await buildLesson({ tag: params.tag || null, module: mod, attemptId: params.attempt || null });
    setLesson(l);
    setPhase("intro");
  }, [params.tag, params.module, params.attempt]);

  useEffect(() => {
    void load();
  }, [load]);

  const begin = useCallback((exercises: Exercise[]) => {
    setQueue(exercises);
    setPos(0);
    setAnswer(EMPTY);
    setFeedback(null);
    setLives(LIVES);
    setCombo(0);
    setBestCombo(0);
    setSolved(new Set());
    firstTry.current = new Set();
    missed.current = new Set();
    skipped.current = new Set();
    mistakes.current = 0;
    startedAt.current = Date.now();
    setPhase("play");
  }, []);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  }, []);

  // Hardware back leaves the lesson (no progress is saved mid-lesson).
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const total = lesson?.exercises.length ?? 0;
  const ex = phase === "play" ? queue[pos] : undefined;
  const bank = useMemo(() => (ex?.kind === "build" ? shuffle(bankFor(ex)) : []), [ex]);

  const ready = (() => {
    if (!ex) return false;
    switch (ex.kind) {
      case "choose":
      case "gap":
        return answer.choice != null;
      case "tap_fix":
        return answer.tapFix.tapped != null && answer.tapFix.fix != null;
      case "build":
        return answer.built.length > 0;
      case "say":
        return answer.say.stage === "scored" || (answer.say.stage === "self" && answer.say.said != null);
    }
  })();

  const isCorrect = (e: Exercise): boolean => {
    switch (e.kind) {
      case "choose":
      case "gap":
        return answer.choice === e.answer;
      case "tap_fix":
        return answer.tapFix.tapped === e.wrongIndex && answer.tapFix.fix === e.answer;
      case "build":
        return buildMatches(e.answer, answer.built.map((i) => bank[i]));
      case "say":
        return answer.say.stage === "scored" ? answer.say.result.score >= SAY_PASS : answer.say.stage === "self" && answer.say.said === true;
    }
  };

  const check = () => {
    if (!ex) return;
    const ok = isCorrect(ex);
    if (ok) {
      if (!missed.current.has(ex.id)) firstTry.current.add(ex.id);
      setSolved((s) => new Set(s).add(ex.id));
      const c = combo + 1;
      setCombo(c);
      setBestCombo((b) => Math.max(b, c));
      setFeedback({ correct: true, title: c >= 3 ? `${c} in a row!` : PRAISE[Math.floor(Math.random() * PRAISE.length)], detail: ex.explanation });
    } else {
      missed.current.add(ex.id);
      mistakes.current += 1;
      setCombo(0);
      setLives((l) => l - 1);
      setFeedback({ correct: false, title: "Not quite", answerText: answerTextFor(ex), detail: ex.explanation });
    }
  };

  /** "Can't speak now": skips a Say-it exercise without losing a life. */
  const skipSpeaking = () => {
    if (!ex) return;
    skipped.current.add(ex.id);
    setSolved((s) => new Set(s).add(ex.id));
    setFeedback({ correct: true, skipped: true, title: "Skipped for now", detail: "Say-it exercises come back in your next lesson." });
  };

  const finish = async () => {
    if (!lesson) return;
    const counted = lesson.exercises.filter((e) => !skipped.current.has(e.id));
    const ft = counted.filter((e) => firstTry.current.has(e.id)).length;
    const seconds = (Date.now() - startedAt.current) / 1000;
    const xp = lessonXp(counted.length, ft, mistakes.current);
    setResult({ xp, firstTry: ft, mistakes: mistakes.current, seconds, saved: false });
    setPhase("done");
    finishRoadmap(params.roadmap);
    // Vault cards: right first time = 5, needed a retry = 2.
    const vault: Record<string, number> = {};
    for (const e of counted) if (e.vaultId) vault[e.vaultId] = Math.min(vault[e.vaultId] ?? 5, firstTry.current.has(e.id) ? 5 : 2);
    const saved = await finishLesson({
      module: lesson.module,
      skillTag: lesson.skillTag,
      source,
      exercises: Math.max(1, counted.length),
      correctFirstTry: ft,
      mistakes: mistakes.current,
      durationSeconds: seconds,
      vault,
    });
    if (saved) setResult((r) => (r ? { ...r, xp: saved.xp, streak: saved.streak_count, saved: true } : r));
  };

  const next = () => {
    if (!ex || !feedback) return;
    const wasWrong = !feedback.correct;
    setFeedback(null);
    setAnswer(EMPTY);
    if (wasWrong && lives <= 0) {
      setPhase("out");
      return;
    }
    let q = queue;
    // A missed exercise comes back at the end, once it's been explained.
    if (wasWrong) q = [...queue, { ...ex }];
    setQueue(q);
    if (pos + 1 >= q.length) void finish();
    else setPos(pos + 1);
  };

  // ---- Progress bar ----
  const progress = total ? Math.min(1, solved.size / total) : 0;
  const bar = useSharedValue(0);
  useEffect(() => {
    bar.value = withTiming(progress, { duration: 380 });
  }, [progress, bar]);
  const barStyle = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));
  const heartPop = useSharedValue(1);
  useEffect(() => {
    if (lives < LIVES) heartPop.value = withSequence(withTiming(1.35, { duration: 120 }), withSpring(1, { damping: 6 }));
  }, [lives, heartPop]);
  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: heartPop.value }] }));

  // ------------------------------------------------------------------ views
  if (phase === "loading" || !lesson) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <KiloHead width={96} />
        <Text style={styles.h2}>Building your lesson…</Text>
        <Text style={styles.body}>Picking your mistakes and writing fresh practice on the same rule.</Text>
      </View>
    );
  }

  if (phase === "intro") {
    const mine = lesson.exercises.filter((e) => e.origin === "mine").length;
    const fresh = lesson.exercises.length - mine;
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="dark" />
        <TopClose onPress={close} />
        <ScrollView contentContainerStyle={styles.introBody} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeIn.duration(250)} style={{ alignItems: "center", gap: 6 }}>
            <Text style={styles.kicker}>FIX-IT DRILL</Text>
            <Text style={styles.h1}>{lesson.title}</Text>
          </Animated.View>
          <View style={styles.ruleRow}>
            <KiloHead width={72} />
            <View style={styles.bubble}>
              <Text style={styles.bubbleLabel}>Today's rule</Text>
              <Text style={styles.bubbleText}>{lesson.rule}</Text>
            </View>
          </View>
          <View style={styles.statsRow}>
            <Stat value={`${lesson.exercises.length}`} label="exercises" />
            <Stat value={`~${Math.max(3, Math.round(lesson.exercises.length * 0.5))}`} label="minutes" />
            <Stat value={`${LIVES}`} label="lives" heart />
          </View>
          <Text style={styles.body}>
            {mine ? `${mine} from your own mistakes` : "Practice examples"}
            {fresh ? ` + ${fresh} new sentences on the same rule` : ""}.
          </Text>
        </ScrollView>
        <View style={styles.footer}>
          <Button label="Start lesson" onPress={() => begin(lesson.exercises)} />
        </View>
      </View>
    );
  }

  if (phase === "out") {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="dark" />
        <KiloHead width={110} />
        <Text style={styles.h1}>Out of lives</Text>
        <Text style={styles.body}>That rule is tricky. Read it once more, then try a fresh run.</Text>
        <View style={[styles.bubble, { flex: 0, alignSelf: "stretch" }]}>
          <Text style={styles.bubbleLabel}>The rule</Text>
          <Text style={styles.bubbleText}>{lesson.rule}</Text>
        </View>
        <View style={styles.stack}>
          <Button label="Try again" onPress={() => begin(shuffle(lesson.exercises))} />
          <Button label="End lesson" variant="secondary" onPress={close} />
        </View>
      </View>
    );
  }

  if (phase === "done" && result) {
    const counted = Math.max(1, lesson.exercises.length - skipped.current.size);
    const accuracy = Math.round((result.firstTry / counted) * 100);
    const mins = Math.floor(result.seconds / 60);
    const secs = Math.round(result.seconds % 60);
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="dark" />
        <Animated.View entering={ZoomIn.springify().damping(10)}>
          <KiloHead width={120} />
        </Animated.View>
        <Text style={styles.h1}>{result.mistakes === 0 ? "Perfect lesson!" : "Lesson complete!"}</Text>
        <Animated.View entering={FadeIn.delay(200)} style={styles.xpLip}>
          <View style={styles.xpPill}>
            <Text style={styles.xpText}>+{result.xp} XP</Text>
          </View>
        </Animated.View>
        <View style={styles.statsRow}>
          <Stat value={`${accuracy}%`} label="first try" />
          <Stat value={`${mins}:${`${secs}`.padStart(2, "0")}`} label="time" />
          <Stat value={`${bestCombo}`} label="best combo" />
        </View>
        <Text style={styles.body}>
          {result.saved
            ? `${result.streak ? `Streak: ${result.streak} ${result.streak === 1 ? "day" : "days"}. ` : ""}Your weak-spot score and Mistake Vault are updated.`
            : "Nice work. Sign in with an active plan to save XP and update your plan."}
        </Text>
        <View style={styles.stack}>
          <Button label="Continue" onPress={close} />
          <Button label="Practise again" variant="secondary" onPress={() => void load()} />
        </View>
      </View>
    );
  }

  if (!ex) return null;
  const speakAfter = feedback ? spokenFor(ex) : null;
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Quit lesson" hitSlop={10}>
          <CloseIcon size={22} color={colors.textSubtle} />
        </Pressable>
        <View style={styles.track} accessibilityLabel={`${solved.size} of ${total} done`}>
          <Animated.View style={[styles.fill, barStyle]} />
        </View>
        <Animated.View style={[styles.lives, heartStyle]} accessibilityLabel={`${lives} lives left`}>
          <HeartIcon size={20} color={colors.error} off={lives <= 0} />
          <Text style={styles.livesText}>{Math.max(0, lives)}</Text>
        </Animated.View>
      </View>

      <ScrollView contentContainerStyle={[styles.playBody, { paddingBottom: 220 + insets.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.promptRow}>
          {ex.origin === "mine" ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>YOUR MISTAKE</Text>
            </View>
          ) : (
            <View style={[styles.badge, { backgroundColor: colors.chip }]}>
              <Text style={[styles.badgeText, { color: colors.chipInk }]}>NEW SENTENCE</Text>
            </View>
          )}
          {combo >= 2 ? (
            <Animated.View entering={ZoomIn} style={[styles.badge, { backgroundColor: colors.xpGold }]}>
              <Text style={[styles.badgeText, { color: colors.inkDeep }]}>{combo} IN A ROW</Text>
            </Animated.View>
          ) : null}
        </View>
        <Text style={styles.prompt}>{ex.prompt}</Text>

        <Animated.View key={`${ex.id}-${pos}`} entering={FadeIn.duration(220)}>
          {ex.kind === "choose" ? <ChooseView ex={ex} value={answer.choice} onChange={(i) => setAnswer({ ...answer, choice: i })} checked={!!feedback} /> : null}
          {ex.kind === "gap" ? <GapView ex={ex} value={answer.choice} onChange={(i) => setAnswer({ ...answer, choice: i })} checked={!!feedback} /> : null}
          {ex.kind === "tap_fix" ? <TapFixView ex={ex} value={answer.tapFix} onChange={(v) => setAnswer({ ...answer, tapFix: v })} checked={!!feedback} /> : null}
          {ex.kind === "build" ? (
            <BuildView ex={ex} bank={bank} value={answer.built} onChange={(v) => setAnswer({ ...answer, built: v })} checked={!!feedback} correct={feedback?.correct ?? false} />
          ) : null}
          {ex.kind === "say" ? <SayView ex={ex} value={answer.say} onChange={(v) => setAnswer({ ...answer, say: v })} checked={!!feedback} /> : null}
        </Animated.View>
      </ScrollView>

      {/* Bottom: Check button, or the feedback sheet after checking */}
      {feedback ? (
        <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + 16, backgroundColor: feedback.correct ? colors.successTint : colors.errorTint }]}>
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { color: feedback.correct ? colors.successDeep : colors.errorDeep }]}>{feedback.title}</Text>
            {speakAfter ? <HearButton text={speakAfter} size={38} /> : null}
          </View>
          {feedback.answerText ? (
            <Text style={[styles.sheetText, { color: colors.errorDeep }]}>
              <Text style={{ fontFamily: fonts.heading }}>Correct answer: </Text>
              {feedback.answerText}
            </Text>
          ) : null}
          {feedback.detail ? <Text style={styles.sheetText}>{feedback.detail}</Text> : null}
          <Button label="Continue" onPress={next} />
        </Animated.View>
      ) : (
        <View style={[styles.checkBar, { paddingBottom: insets.bottom + 16 }]}>
          {ex.kind === "say" && answer.say.stage !== "scored" && answer.say.stage !== "self" ? (
            <Pressable onPress={skipSpeaking} accessibilityRole="button" hitSlop={8} style={{ alignSelf: "center", paddingVertical: 4 }}>
              <Text style={styles.skip}>Can't speak now</Text>
            </Pressable>
          ) : null}
          <Button label="Check" disabled={!ready} onPress={check} />
        </View>
      )}
    </View>
  );
}

function TopClose({ onPress }: { onPress: () => void }) {
  return (
    <View style={[styles.topBar, { justifyContent: "flex-start" }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
        <CloseIcon size={22} color={colors.textSubtle} />
      </Pressable>
    </View>
  );
}

function Stat({ value, label, heart }: { value: string; label: string; heart?: boolean }) {
  return (
    <View style={styles.stat}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        {heart ? <HeartIcon size={18} color={colors.error} /> : null}
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  center: { flex: 1, backgroundColor: colors.sheet, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 24 },
  stack: { alignSelf: "stretch", gap: 10, marginTop: 8 },
  h1: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 32, color: colors.ink, textAlign: "center" },
  h2: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: colors.ink, textAlign: "center" },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: "center" },
  kicker: { fontFamily: fonts.heading, fontSize: 12, letterSpacing: 1, color: colors.primary },

  topBar: { height: 56, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20 },
  track: { flex: 1, height: 14, borderRadius: radius.pill, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.primary },
  lives: { flexDirection: "row", alignItems: "center", gap: 4 },
  livesText: { fontFamily: fonts.brand, fontSize: 18, color: colors.error },

  introBody: { paddingHorizontal: 24, paddingTop: 12, gap: 22, alignItems: "center" },
  ruleRow: { flexDirection: "row", alignItems: "flex-end", gap: 10, alignSelf: "stretch" },
  bubble: { flex: 1, backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 4 },
  bubbleLabel: { fontFamily: fonts.heading, fontSize: 12, letterSpacing: 0.6, color: colors.textSubtle },
  bubbleText: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 24, color: colors.ink },
  statsRow: { flexDirection: "row", gap: 10, alignSelf: "stretch" },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, alignItems: "center", gap: 2 },
  statValue: { fontFamily: fonts.brand, fontSize: 22, color: colors.ink },
  statLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
  footer: { paddingHorizontal: 24, paddingTop: 8 },

  playBody: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  promptRow: { flexDirection: "row", gap: 8 },
  badge: { borderRadius: radius.pill, backgroundColor: colors.primaryTint, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.6, color: colors.primaryDark },
  prompt: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.ink },

  checkBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 8, backgroundColor: colors.sheet, borderTopWidth: 1, borderTopColor: colors.border },
  skip: { fontFamily: fonts.bodySemibold, fontSize: 14, color: colors.textSubtle },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 18, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { fontFamily: fonts.headingHeavy, fontSize: 22, lineHeight: 28 },
  sheetText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.textBody },

  xpLip: { borderRadius: radius.pill, backgroundColor: colors.xpGoldLip, paddingBottom: 4 },
  xpPill: { borderRadius: radius.pill, backgroundColor: colors.xpGold, paddingHorizontal: 26, paddingVertical: 10 },
  xpText: { fontFamily: fonts.brand, fontSize: 28, color: colors.inkDeep },
});
