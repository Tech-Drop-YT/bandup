import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeInDown, SlideInDown, ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { CheckIcon, CloseIcon, StarsIcon } from "@/components/icons";
import { Critter } from "@/components/cast/Critter";
import { finishRoadmap } from "@/components/test/screenBits";
import { useBadgeStore } from "@/store/useBadgeStore";
import {
  BuildView,
  ChooseView,
  EMPTY_MATCH,
  GapView,
  HearButton,
  ListenView,
  MatchView,
  SAY_PASS,
  SayView,
  TapFixView,
  bankFor,
  type MatchValue,
  type SayValue,
  type TapFixValue,
} from "@/components/drill/DrillExercises";
import { buildMatches, shuffle } from "@/lib/drills/generate";
import { MAX_ROUNDS, ROUNDS_TO_MASTER, ROUND_PASS, ROUND_SIZE, buildLesson, finishLesson, lessonXp, nextRound } from "@/lib/drills/lesson";
import type { CoachTeach, DrillSource, Exercise, Lesson } from "@/lib/drills/types";
import { MODULES, type Module } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";
import { useCoachStore } from "@/store/useCoachStore";
import { colors, fonts, radius } from "@/theme/tokens";

const PRAISE = ["Nice!", "Spot on!", "Great fix!", "That's Band 8 thinking!", "Exactly right!", "Well done!"];

type Answer = { choice: number | null; tapFix: TapFixValue; built: number[]; say: SayValue; match: MatchValue };
const EMPTY: Answer = { choice: null, tapFix: { tapped: null, fix: null }, built: [], say: { stage: "idle" }, match: EMPTY_MATCH };

type Phase = "loading" | "teach" | "play" | "round" | "next" | "done";
type Feedback = { correct: boolean; title: string; detail?: string; answerText?: string; skipped?: boolean };
type RoundScore = { firstTry: number; counted: number; passed: boolean };

function answerTextFor(ex: Exercise): string {
  switch (ex.kind) {
    case "choose":
    case "gap":
    case "listen":
      return ex.options[ex.answer];
    case "tap_fix":
      return `${ex.tokens[ex.wrongIndex]} → ${ex.options[ex.answer]}`;
    case "build":
      return ex.answer.join(" ");
    case "say":
      return ex.sentence;
    case "match":
      return ex.pairs.map((p) => `${p[0]} = ${p[1]}`).join(", ");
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

const keyOf = (e: Exercise) => (e as Exercise & { key?: string }).key ?? e.id;

/**
 * Fix-it coach: teaches the rule behind a mistake, gives a mini test, then new scenarios on the
 * same rule until it is mastered (two passed rounds), re-teaching it another way after a miss.
 */
export default function DrillScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tag?: string; module?: string; attempt?: string; source?: string; roadmap?: string }>();
  const source: DrillSource = (["path", "report", "vault", "progress"].includes(params.source ?? "") ? params.source : "vault") as DrillSource;

  const [phase, setPhase] = useState<Phase>("loading");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [teachMode, setTeachMode] = useState<"teach" | "reteach">("teach");
  const [round, setRound] = useState(0);
  const [roundItems, setRoundItems] = useState<Exercise[]>([]);
  const [queue, setQueue] = useState<Exercise[]>([]);
  const [pos, setPos] = useState(0);
  const [answer, setAnswer] = useState<Answer>(EMPTY);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [solved, setSolved] = useState<Set<string>>(new Set());
  const [scores, setScores] = useState<RoundScore[]>([]);
  const [result, setResult] = useState<{ xp: number; mastered: boolean; seconds: number; streak?: number; saved: boolean } | null>(null);

  const firstTry = useRef(new Set<string>());
  const missed = useRef(new Set<string>());
  const skipped = useRef(new Set<string>());
  const shown = useRef(new Set<string>());
  const totals = useRef({ exercises: 0, firstTry: 0, mistakes: 0 });
  const vaultQ = useRef<Record<string, number>>({});
  const startedAt = useRef(Date.now());
  const userId = useAuthStore((s) => s.user?.id ?? null);

  const load = useCallback(async () => {
    setPhase("loading");
    const mod = MODULES.includes(params.module as Module) ? (params.module as Module) : null;
    const l = await buildLesson({ tag: params.tag || null, module: mod, attemptId: params.attempt || null });
    setLesson(l);
    setTeachMode("teach");
    setRound(0);
    setScores([]);
    setResult(null);
    shown.current = new Set();
    totals.current = { exercises: 0, firstTry: 0, mistakes: 0 };
    vaultQ.current = {};
    startedAt.current = Date.now();
    setBestCombo(0);
    setPhase("teach");
  }, [params.tag, params.module, params.attempt]);

  useEffect(() => {
    void load();
  }, [load]);

  const startRound = useCallback((exercises: Exercise[]) => {
    for (const e of exercises) shown.current.add(keyOf(e));
    setRoundItems(exercises);
    setQueue(exercises);
    setPos(0);
    setAnswer(EMPTY);
    setFeedback(null);
    setCombo(0);
    setSolved(new Set());
    firstTry.current = new Set();
    missed.current = new Set();
    skipped.current = new Set();
    setPhase("play");
  }, []);

  /** Back to where the student left off: their plan, past the report they came from. */
  const leave = useCallback(() => {
    if (source === "report") router.dismissTo("/home");
    else if (router.canGoBack()) router.back();
    else router.replace("/home");
  }, [source]);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const ex = phase === "play" ? queue[pos] : undefined;
  const bank = useMemo(() => (ex?.kind === "build" ? shuffle(bankFor(ex)) : []), [ex]);
  const setMatch = useCallback((m: MatchValue) => setAnswer((a) => ({ ...a, match: m })), []);

  const ready = (() => {
    if (!ex) return false;
    switch (ex.kind) {
      case "choose":
      case "gap":
      case "listen":
        return answer.choice != null;
      case "tap_fix":
        return answer.tapFix.tapped != null && answer.tapFix.fix != null;
      case "build":
        return answer.built.length > 0;
      case "say":
        return answer.say.stage === "scored" || (answer.say.stage === "self" && answer.say.said != null);
      case "match":
        return answer.match.matched.length === ex.pairs.length;
    }
  })();

  const isCorrect = (e: Exercise): boolean => {
    switch (e.kind) {
      case "choose":
      case "gap":
      case "listen":
        return answer.choice === e.answer;
      case "tap_fix":
        return answer.tapFix.tapped === e.wrongIndex && answer.tapFix.fix === e.answer;
      case "build":
        return buildMatches(e.answer, answer.built.map((i) => bank[i]));
      case "say":
        return answer.say.stage === "scored" ? answer.say.result.score >= SAY_PASS : answer.say.stage === "self" && answer.say.said === true;
      case "match":
        // Every pair ends up matched; a wrong tap on the way counts as a miss.
        return answer.match.misses === 0;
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
      totals.current.mistakes += 1;
      setCombo(0);
      if (ex.kind === "match") setSolved((s) => new Set(s).add(ex.id));
      setFeedback({ correct: false, title: ex.kind === "match" ? "Matched, with a slip" : "Not quite", answerText: answerTextFor(ex), detail: ex.explanation });
    }
  };

  /** "Can't speak now": skips a Say-it exercise without counting it. */
  const skipSpeaking = () => {
    if (!ex) return;
    skipped.current.add(ex.id);
    setSolved((s) => new Set(s).add(ex.id));
    setFeedback({ correct: true, skipped: true, title: "Skipped for now", detail: "Say-it exercises come back in your next lesson." });
  };

  const finish = async (mastered: boolean, rounds = scores.length) => {
    if (!lesson) return;
    const seconds = (Date.now() - startedAt.current) / 1000;
    const t = totals.current;
    const xp = lessonXp(Math.max(1, t.exercises), t.firstTry, t.mistakes) + (mastered ? 20 : 0);
    setResult({ xp, mastered, seconds, saved: false });
    setPhase("done");
    // The plan's drill step counts as done once the rule is mastered or every round was tried.
    if (mastered || rounds >= MAX_ROUNDS) finishRoadmap(params.roadmap);
    if (mastered) useBadgeStore.getState().addRuleMastered(userId);
    useCoachStore.getState().markSeen(userId, [...shown.current]);
    const saved = await finishLesson({
      module: lesson.module,
      skillTag: lesson.skillTag,
      source,
      exercises: Math.max(1, t.exercises),
      correctFirstTry: t.firstTry,
      mistakes: t.mistakes,
      durationSeconds: seconds,
      vault: vaultQ.current,
    });
    if (saved) setResult((r) => (r ? { ...r, xp: saved.xp, streak: saved.streak_count, saved: true } : r));
  };

  /** Scores the finished round and decides: mastered, another scenario, or re-teach. */
  const endRound = () => {
    const counted = roundItems.filter((e) => !skipped.current.has(e.id));
    const ft = counted.filter((e) => firstTry.current.has(e.id)).length;
    const need = Math.min(ROUND_PASS, Math.max(1, counted.length - 1));
    const passed = counted.length > 0 && ft >= need;
    totals.current.exercises += counted.length;
    totals.current.firstTry += ft;
    for (const e of counted) if (e.vaultId) vaultQ.current[e.vaultId] = Math.min(vaultQ.current[e.vaultId] ?? 5, firstTry.current.has(e.id) ? 5 : 2);
    const next = [...scores, { firstTry: ft, counted: counted.length, passed }];
    setScores(next);
    const passedCount = next.filter((r) => r.passed).length;
    if (passed && passedCount >= ROUNDS_TO_MASTER) return void finish(true, next.length);
    if (next.length >= MAX_ROUNDS) return void finish(false, next.length);
    setPhase("round");
  };

  const goNextRound = async (afterReteach: boolean) => {
    if (!lesson) return;
    if (!afterReteach && !scores[scores.length - 1]?.passed) {
      setTeachMode("reteach");
      setPhase("teach");
      return;
    }
    setPhase("next");
    const items = await nextRound(lesson, shown.current);
    setRound((r) => r + 1);
    startRound(items);
  };

  const next = () => {
    if (!ex || !feedback) return;
    const wasWrong = !feedback.correct;
    setFeedback(null);
    setAnswer(EMPTY);
    let q = queue;
    // A missed exercise comes back at the end of the round, once it's been explained.
    // Only once: a second miss on the retry moves on, so a round always ends.
    if (wasWrong && ex.kind !== "match" && !queue.slice(0, pos).some((item) => item.id === ex.id)) q = [...queue, { ...ex }];
    setQueue(q);
    if (pos + 1 >= q.length) endRound();
    else setPos(pos + 1);
  };

  // ---- Progress bar (this round) ----
  const progress = roundItems.length ? Math.min(1, solved.size / roundItems.length) : 0;
  const bar = useSharedValue(0);
  useEffect(() => {
    bar.value = withTiming(progress, { duration: 380 });
  }, [progress, bar]);
  const barStyle = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));
  const passedRounds = scores.filter((r) => r.passed).length;

  // ------------------------------------------------------------------ views
  if (phase === "loading" || phase === "next" || !lesson) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Critter who="kilo" size={110} mood="think" talking />
        <Text style={styles.h2}>{phase === "next" ? "Writing a new scenario…" : "Building your lesson…"}</Text>
        <Text style={styles.body}>{phase === "next" ? "Same rule, new sentences." : "Finding the rule behind your mistake and writing fresh practice."}</Text>
      </View>
    );
  }

  if (phase === "teach") {
    const t: CoachTeach = teachMode === "teach" ? lesson.coach.teach : lesson.coach.reteach;
    const mine = lesson.coach.yourMistake;
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <TopClose onPress={close} />
        <ScrollView contentContainerStyle={[styles.teachBody, { paddingBottom: 140 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeIn.duration(250)} style={{ gap: 6 }}>
            <Text style={styles.kicker}>{teachMode === "teach" ? "QUICK LESSON" : "ANOTHER WAY TO SEE IT"}</Text>
            <Text style={[styles.h1, { textAlign: "left" }]}>{lesson.coach.concept}</Text>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(80)} style={styles.ruleRow}>
            <Critter who="kilo" size={76} mood="happy" />
            <View style={styles.bubble}>
              <Text style={styles.bubbleText}>{t.explain}</Text>
            </View>
          </Animated.View>

          {teachMode === "teach" && mine ? (
            <Animated.View entering={FadeInDown.delay(140)} style={styles.card}>
              <Text style={styles.cardLabel}>YOUR MISTAKE</Text>
              <Text style={[styles.exWrong, { textDecorationLine: "none" }]}>{mine.wrong}</Text>
              <Text style={styles.exRight}>✓ {mine.right}</Text>
              {mine.why ? <Text style={styles.cardNote}>{mine.why}</Text> : null}
            </Animated.View>
          ) : null}

          <Animated.View entering={FadeInDown.delay(200)} style={styles.card}>
            <Text style={styles.cardLabel}>EXAMPLES</Text>
            {t.examples.slice(0, 3).map((e, i) => (
              <View key={i} style={{ gap: 4 }}>
                <Text style={styles.exWrong}>✗ {e.wrong}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Text style={[styles.exRight, { flex: 1 }]}>✓ {e.right}</Text>
                  <HearButton text={e.right} size={34} />
                </View>
              </View>
            ))}
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(260)} style={styles.tipCard}>
            <StarsIcon size={18} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.cardLabel}>REMEMBER</Text>
              <Text style={styles.tipText}>{t.tip}</Text>
            </View>
          </Animated.View>
          {t.trap ? (
            <Animated.View entering={FadeInDown.delay(320)} style={styles.trapCard}>
              <Text style={[styles.cardLabel, { color: colors.inkDeep }]}>WATCH OUT</Text>
              <Text style={styles.tipText}>{t.trap}</Text>
            </Animated.View>
          ) : null}
          <Text style={styles.body}>
            {teachMode === "teach"
              ? `Next: a ${ROUND_SIZE}-question mini test. Pass it and one new scenario to master this rule.`
              : "Now a fresh scenario on the same rule. You've got this."}
          </Text>
        </ScrollView>
        <View style={[styles.checkBar, { paddingBottom: insets.bottom + 16 }]}>
          <Button
            label={teachMode === "teach" ? "Start mini test" : "Try a new scenario"}
            onPress={() => (teachMode === "teach" ? startRound(lesson.exercises) : void goNextRound(true))}
          />
        </View>
      </View>
    );
  }

  if (phase === "round") {
    const last = scores[scores.length - 1];
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="dark" />
        <Animated.View entering={ZoomIn.springify().damping(12)}>
          <Critter who="kilo" size={130} mood={last?.passed ? "cheer" : "think"} gesture={last?.passed ? "cheer" : "none"} />
        </Animated.View>
        <Text style={styles.h1}>{last?.passed ? "Round passed!" : "Almost there"}</Text>
        <Text style={styles.body}>
          {last ? `${last.firstTry} of ${last.counted} right first time. ` : ""}
          {last?.passed ? "Let's check it sticks with a brand-new scenario." : "Let's look at the rule another way, then try new sentences."}
        </Text>
        <Mastery passed={passedRounds} />
        <View style={styles.stack}>
          <Button label={last?.passed ? "Next scenario" : "See it another way"} onPress={() => void goNextRound(false)} />
          <Button label="Stop for now" variant="secondary" onPress={() => void finish(false)} />
        </View>
      </View>
    );
  }

  if (phase === "done" && result) {
    const mins = Math.floor(result.seconds / 60);
    const secs = Math.round(result.seconds % 60);
    const counted = Math.max(1, totals.current.exercises);
    const accuracy = Math.round((totals.current.firstTry / counted) * 100);
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="dark" />
        <Animated.View entering={ZoomIn.springify().damping(10)}>
          <Critter who="kilo" size={150} mood={result.mastered ? "cheer" : "happy"} gesture={result.mastered ? "cheer" : "wave"} />
        </Animated.View>
        <Text style={styles.h1}>{result.mastered ? "Rule mastered!" : "Good progress"}</Text>
        <Text style={styles.body}>
          {result.mastered ? `You've fixed "${lesson.coach.concept}". Quick reviews later will keep it fresh.` : `"${lesson.coach.concept}" needs a little more time. Try it again tomorrow and it will click.`}
        </Text>
        <Animated.View entering={FadeIn.delay(200)} style={styles.xpLip}>
          <View style={styles.xpPill}>
            <Text style={styles.xpText}>+{result.xp} XP</Text>
          </View>
        </Animated.View>
        <View style={styles.statsRow}>
          <Stat value={`${accuracy}%`} label="first try" />
          <Stat value={`${scores.length}`} label={scores.length === 1 ? "round" : "rounds"} />
          <Stat value={`${mins}:${`${secs}`.padStart(2, "0")}`} label="time" />
        </View>
        {!result.saved ? <Text style={[styles.body, { fontSize: 13 }]}>Sign in with an active plan to save XP and update your plan.</Text> : result.streak ? <Text style={[styles.body, { fontSize: 13 }]}>Streak: {result.streak} {result.streak === 1 ? "day" : "days"}.</Text> : null}
        <View style={styles.stack}>
          <Button label="Continue where I left off" onPress={leave} />
          {!result.mastered ? <Button label="Keep practising this rule" variant="secondary" onPress={() => void load()} /> : null}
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
        <View style={styles.track} accessibilityLabel={`${solved.size} of ${roundItems.length} done`}>
          <Animated.View style={[styles.fill, barStyle]} />
        </View>
        <Mastery passed={passedRounds} small />
      </View>

      <ScrollView contentContainerStyle={[styles.playBody, { paddingBottom: 220 + insets.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.promptRow}>
          <View style={[styles.badge, { backgroundColor: colors.chip }]}>
            <Text style={[styles.badgeText, { color: colors.chipInk }]}>{round === 0 ? "MINI TEST" : `NEW SCENARIO ${round}`}</Text>
          </View>
          {ex.origin === "mine" ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>YOUR MISTAKE</Text>
            </View>
          ) : null}
          {combo >= 2 ? (
            <Animated.View entering={ZoomIn} style={[styles.badge, { backgroundColor: colors.xpGold }]}>
              <Text style={[styles.badgeText, { color: colors.inkDeep }]}>{combo} IN A ROW</Text>
            </Animated.View>
          ) : null}
        </View>
        <Text style={styles.prompt}>{ex.prompt}</Text>

        <Animated.View key={`${ex.id}-${pos}`} entering={FadeIn.duration(220)}>
          {ex.kind === "choose" ? <ChooseView ex={ex} value={answer.choice} onChange={(i) => setAnswer({ ...answer, choice: i })} checked={!!feedback} /> : null}
          {ex.kind === "listen" ? <ListenView ex={ex} value={answer.choice} onChange={(i) => setAnswer({ ...answer, choice: i })} checked={!!feedback} /> : null}
          {ex.kind === "gap" ? <GapView ex={ex} value={answer.choice} onChange={(i) => setAnswer({ ...answer, choice: i })} checked={!!feedback} /> : null}
          {ex.kind === "tap_fix" ? <TapFixView ex={ex} value={answer.tapFix} onChange={(v) => setAnswer({ ...answer, tapFix: v })} checked={!!feedback} /> : null}
          {ex.kind === "build" ? (
            <BuildView ex={ex} bank={bank} value={answer.built} onChange={(v) => setAnswer({ ...answer, built: v })} checked={!!feedback} correct={feedback?.correct ?? false} />
          ) : null}
          {ex.kind === "say" ? <SayView ex={ex} value={answer.say} onChange={(v) => setAnswer({ ...answer, say: v })} checked={!!feedback} /> : null}
          {ex.kind === "match" ? <MatchView ex={ex} value={answer.match} onChange={setMatch} checked={!!feedback} /> : null}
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
          {!feedback.correct && !feedback.skipped ? <Text style={[styles.sheetText, { fontSize: 13 }]}>You'll get this one again at the end of the round.</Text> : null}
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

/** Mastery: one dot per round to pass. Filled = passed. */
function Mastery({ passed, small }: { passed: number; small?: boolean }) {
  const size = small ? 22 : 34;
  return (
    <View style={{ flexDirection: "row", gap: small ? 4 : 8 }} accessibilityLabel={`${passed} of ${ROUNDS_TO_MASTER} rounds passed`}>
      {Array.from({ length: ROUNDS_TO_MASTER }, (_, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: i < passed ? colors.success : colors.track }}>
          {i < passed ? <CheckIcon size={size * 0.55} color={colors.white} /> : null}
        </View>
      ))}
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

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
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

  teachBody: { paddingHorizontal: 20, paddingTop: 4, gap: 16 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 10 },
  cardLabel: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.8, color: colors.primary },
  cardNote: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  exWrong: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22, color: colors.errorDeep, textDecorationLine: "line-through" },
  exRight: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 23, color: colors.successDeep },
  tipCard: { flexDirection: "row", gap: 12, backgroundColor: colors.primaryTint, borderRadius: radius.card, padding: 16 },
  trapCard: { backgroundColor: colors.warnTint, borderRadius: radius.card, borderWidth: 1, borderColor: colors.accentYellow, padding: 16, gap: 4 },
  tipText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22, color: colors.ink },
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
