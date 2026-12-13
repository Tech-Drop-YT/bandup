import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Speech from "expo-speech";
import { Button } from "@/components/Button";
import { Tap } from "@/components/Tap";
import { CoverImage } from "@/components/CoverImage";
import { HeadphonesIcon, LockIcon, OnceInfoIcon, PlayIcon } from "@/components/diagnostic/bandCheckIcons";
import type { FullTest } from "@/content/practiceTests";
import { colors, fonts } from "@/theme/tokens";
import { ObjectiveQuestions } from "./ObjectiveQuestions";
import { TestShell, confirmLeave, fmtClock, useCountdown } from "./TestShell";

const bg = require("../../../assets/images/diagnostic-listening-bg.jpg");

type Phase = "ready" | "playing" | "done";

/**
 * Plays the recording exactly once (no pause, no rewind). Order of sources:
 * the test's audio file, else the script read aloud by the phone's text-to-speech,
 * else a silent timer, so the flow is never blocked by a missing file.
 */
function useSinglePlay(test: FullTest) {
  const player = useAudioPlayer(test.audioUrl ? { uri: test.audioUrl } : null);
  const status = useAudioPlayerStatus(player);
  const [phase, setPhase] = useState<Phase>("ready");
  const [simElapsed, setSimElapsed] = useState(0);
  const startedAt = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const mode: "file" | "speech" | "timer" = test.audioUrl ? "file" : test.transcript ? "speech" : "timer";
  const estimate = mode === "speech" ? Math.max(20, (test.transcript!.split(/\s+/).length / 2.4) | 0) : (test.audioSeconds ?? 60);

  const finish = useCallback(() => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    setPhase("done");
  }, []);

  useEffect(() => {
    if (mode === "file" && phase === "playing" && status.didJustFinish) finish();
  }, [mode, phase, status.didJustFinish, finish]);

  useEffect(
    () => () => {
      if (tick.current) clearInterval(tick.current);
      void Speech.stop();
      try {
        player.pause();
      } catch {}
    },
    [player],
  );

  const play = async () => {
    if (phase !== "ready") return; // single-play lock
    setPhase("playing");
    startedAt.current = Date.now();
    tick.current = setInterval(() => {
      const secs = (Date.now() - startedAt.current) / 1000;
      setSimElapsed(secs);
      if (mode === "timer" && secs >= estimate) finish();
      // Safety net: never leave the questions locked if the speech engine never reports "done".
      if (mode === "speech" && secs >= estimate * 2.5) finish();
    }, 250);
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    } catch {}
    if (mode === "file") {
      try {
        player.play();
      } catch {
        finish();
      }
    } else if (mode === "speech") {
      Speech.speak(test.transcript!, { language: "en-GB", rate: 0.95, onDone: finish, onStopped: finish, onError: finish });
    }
  };

  const total = mode === "file" ? Math.max(1, status.duration || estimate) : estimate;
  const elapsed = phase === "done" ? total : mode === "file" ? status.currentTime : Math.min(simElapsed, total * 0.98);
  return { phase, play, progress: Math.min(1, elapsed / total), total, elapsed, mode };
}

type Props = {
  test: FullTest;
  /** Seconds to answer, counted from Play. Defaults to the test's time limit. */
  answerSeconds?: number;
  mode?: "practice" | "mock";
  onSubmit: (answers: Record<string, string>, timeSpent: number) => void;
  onExit: () => void;
  submitting?: boolean;
};

export function ListeningRunner({ test, answerSeconds, mode = "practice", onSubmit, onExit, submitting }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const audio = useSinglePlay(test);
  const limit = answerSeconds ?? test.timeLimitSeconds;
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submitted = useRef(false);

  const submit = useCallback(
    (elapsed: number) => {
      if (submitted.current) return;
      submitted.current = true;
      void Speech.stop();
      onSubmit(answersRef.current, elapsed);
    },
    [onSubmit],
  );
  const clock = useCountdown(limit, () => submit(limit), audio.phase !== "ready");
  const locked = audio.phase === "ready";
  const answered = test.questions.filter((q) => answers[q.id]?.trim()).length;

  return (
    <TestShell
      ref={scrollRef}
      title={mode === "mock" ? "Mock Exam · Listening" : test.title}
      subtitle={`Listening · ${test.questions.length} questions`}
      onBack={() => confirmLeave(onExit)}
      close={mode === "mock"}
      timeLeft={clock.left}
      progress={answered / Math.max(1, test.questions.length)}
      footer={<Button label={submitting ? "Scoring…" : mode === "mock" ? "Submit Listening" : "Submit answers"} disabled={locked || submitting} onPress={() => submit(clock.elapsed)} />}
    >
      <View style={styles.media}>
        <CoverImage source={bg} />
        <LinearGradient colors={["rgba(12,13,14,0)", "rgba(12,13,14,0.95)"]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.mediaBody}>
          <View style={styles.onceRow}>
            <OnceInfoIcon />
            <Text style={styles.once}>Plays once · no pause, no replay</Text>
          </View>
          <View style={styles.playRow}>
            <Tap
              onPress={() => void audio.play()}
              disabled={audio.phase !== "ready"}
              accessibilityRole="button"
              accessibilityLabel={audio.phase === "ready" ? "Play the recording. It plays once." : audio.phase === "playing" ? "Playing" : "Finished"}
              style={[styles.play, audio.phase !== "ready" && { backgroundColor: "rgba(255,255,255,0.25)" }]}
            >
              {audio.phase === "ready" ? <PlayIcon /> : <HeadphonesIcon />}
            </Tap>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.mediaTitle} numberOfLines={1}>
                {audio.phase === "ready" ? "Tap play when you're ready" : audio.phase === "playing" ? "Listening…" : "Recording finished"}
              </Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${audio.progress * 100}%` }]} />
              </View>
              <Text style={styles.mediaSub}>
                {fmtClock(audio.elapsed)} / {fmtClock(audio.total)}
                {audio.mode === "speech" ? " · read aloud" : ""}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {locked ? (
        <View style={styles.lockNote}>
          <LockIcon />
          <Text style={styles.lockText}>Questions unlock when you press Play. You have {fmtClock(limit)} from then.</Text>
        </View>
      ) : null}

      <ObjectiveQuestions questions={test.questions} answers={answers} setAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))} scrollRef={scrollRef} disabled={locked} />
    </TestShell>
  );
}

const styles = StyleSheet.create({
  media: { height: 168, borderRadius: 24, overflow: "hidden", backgroundColor: colors.inkDeep },
  mediaBody: { flex: 1, justifyContent: "space-between", padding: 16 },
  onceRow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  once: { fontFamily: fonts.heading, fontSize: 12, color: colors.ink },
  playRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  mediaTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.white },
  mediaSub: { fontFamily: fonts.body, fontSize: 12, color: "rgba(255,255,255,0.75)" },
  bar: { height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" },
  barFill: { height: 5, borderRadius: 3, backgroundColor: colors.accentYellow },
  lockNote: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.chip },
  lockText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
});
