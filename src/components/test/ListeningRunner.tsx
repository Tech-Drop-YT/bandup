import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Speech from "expo-speech";
import { Button } from "@/components/Button";
import { Tap } from "@/components/Tap";
import { CoverImage } from "@/components/CoverImage";
import { HeadphonesIcon, LockIcon, OnceInfoIcon, PlayIcon } from "@/components/diagnostic/bandCheckIcons";
import type { FullTest } from "@/content/practiceTests";
import { resetPlaybackRouting } from "@/lib/audioMode";
import { estimateSeconds, preloadVoices, speakScript, type SpeechHandle } from "@/lib/listeningVoice";
import { bundledListeningAudio } from "@/content/listening/audio";
import { advanceListeningTurn, cacheRecording, humanRecordingFor, listeningTurn } from "@/lib/listeningAudioCache";
import { colors, fonts } from "@/theme/tokens";
import { ObjectiveQuestions } from "./ObjectiveQuestions";
import { TestShell, confirmLeave, fmtClock, useCountdown } from "./TestShell";

const bg = require("../../../assets/images/diagnostic-listening-bg.jpg");

type Phase = "ready" | "playing" | "done";

/** A playable remote file: absolute http(s) URL only (relative paths can't load on the phone). */
function playableUrl(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

type Source = "file" | "speech" | "timer";

/**
 * Plays the recording exactly once (no pause, no rewind). Order of sources:
 * 1. the human-voice (Azure) recording made from this exact script: from the phone if it was
 *    downloaded before (instant), else streamed from Supabase while a copy downloads for next time,
 * 2. the recording bundled in the app (Kokoro voice, instant, offline),
 * 3. else the script read by the phone's own voice ("Playing AI Voice"), the last resort.
 * A streamed file that can't load within 10 s switches to 2 (or 3).
 */
function useSinglePlay(test: FullTest) {
  const [human] = useState(() => humanRecordingFor(test.id, test.transcript, playableUrl(test.audioUrl)));
  // This attempt's turn, read before Play advances it, so a phone-voice fallback matches the recording's accent.
  const [turn] = useState(() => listeningTurn(test.id));
  const asset = bundledListeningAudio(test.id, test.transcript);
  const [remoteFailed, setRemoteFailed] = useState(false);
  const url = human && !(remoteFailed && !human.local) ? human.uri : null;
  const player = useAudioPlayer(url ? { uri: url } : asset);
  const status = useAudioPlayerStatus(player);
  const [phase, setPhase] = useState<Phase>("ready");
  const [source, setSource] = useState<Source>(human || asset != null ? "file" : test.transcript ? "speech" : "timer");
  const [simElapsed, setSimElapsed] = useState(0);
  const startedAt = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speech = useRef<SpeechHandle | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const speechSeconds = test.transcript ? estimateSeconds(test.transcript) : 0;
  const estimate = source === "speech" ? speechSeconds : (test.audioSeconds ?? 60);
  /** A streamed MP3 is still buffering: the Play button shows "Loading audio…". */
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const streaming = Boolean(url && human && !human.local);
  const loading = source === "file" && !status.isLoaded && !loadTimedOut;

  // Streaming: save a copy for next time, and give the stream 10 s before falling back.
  useEffect(() => {
    if (!streaming || !url) return;
    void cacheRecording(url);
    const t = setTimeout(() => setLoadTimedOut(true), 10000);
    return () => clearTimeout(t);
  }, [streaming, url]);
  useEffect(() => {
    if (!loadTimedOut || source !== "file" || status.isLoaded || phaseRef.current !== "ready") return;
    console.warn("[listening] recording didn't load in 10 s:", url);
    if (streaming && asset != null) {
      setRemoteFailed(true);
      setLoadTimedOut(false);
    } else {
      if (test.transcript) void preloadVoices();
      setSource(test.transcript ? "speech" : "timer");
    }
  }, [loadTimedOut, source, status.isLoaded, url, streaming, asset, test.transcript]);

  const finish = useCallback(() => {
    if (tick.current) clearInterval(tick.current);
    if (watchdog.current) clearTimeout(watchdog.current);
    tick.current = null;
    setPhase("done");
  }, []);

  useEffect(() => {
    if (source === "file" && phase === "playing" && status.didJustFinish) finish();
  }, [source, phase, status.didJustFinish, finish]);

  useEffect(
    () => () => {
      if (tick.current) clearInterval(tick.current);
      if (watchdog.current) clearTimeout(watchdog.current);
      speech.current?.stop();
      void Speech.stop();
      try {
        player.pause();
      } catch {}
    },
    [player],
  );

  const startSpeech = useCallback(() => {
    setSource("speech");
    startedAt.current = Date.now();
    setSimElapsed(0);
    speech.current?.stop();
    speech.current = speakScript(test.transcript!, {
      voiceTurn: turn,
      onStart: () => console.log("[listening] AI voice started"),
      onDone: finish,
    });
  }, [test.transcript, finish, turn]);

  const play = async () => {
    if (phase !== "ready" || loading) return; // single-play lock
    setPhase("playing");
    advanceListeningTurn(test.id, test.transcript, playableUrl(test.audioUrl)); // the next attempt hears another accent
    startedAt.current = Date.now();
    await resetPlaybackRouting();
    tick.current = setInterval(() => {
      const secs = (Date.now() - startedAt.current) / 1000;
      setSimElapsed(secs);
    }, 250);
    if (source === "file") {
      try {
        player.volume = 1;
        player.play();
      } catch (e) {
        console.warn("[listening] audio file failed", e);
      }
      // The file never started (bad URL, no network): read the script instead.
      watchdog.current = setTimeout(() => {
        if (phaseRef.current !== "playing") return;
        if (player.currentTime > 0.2 || player.playing) return;
        console.warn("[listening] audio file didn't start, using the AI voice");
        try {
          player.pause();
        } catch {}
        if (test.transcript) startSpeech();
        else setSource("timer");
      }, 5000);
    } else if (source === "speech") {
      startSpeech();
    }
  };

  // Timer source, and a safety net if the speech engine never reports "done".
  useEffect(() => {
    if (phase !== "playing") return;
    if (source === "timer" && simElapsed >= estimate) finish();
    if (source === "speech" && simElapsed >= estimate * 2.5) finish();
  }, [phase, source, simElapsed, estimate, finish]);

  const total = source === "file" ? Math.max(1, status.duration || estimate) : estimate;
  const elapsed = phase === "done" ? total : source === "file" ? status.currentTime : Math.min(simElapsed, total * 0.98);
  return { phase, play, progress: Math.min(1, elapsed / total), total, elapsed, mode: source, loading };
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
              disabled={audio.phase !== "ready" || audio.loading}
              accessibilityRole="button"
              accessibilityLabel={audio.loading ? "Loading audio" : audio.phase === "ready" ? "Play the recording. It plays once." : audio.phase === "playing" ? "Playing" : "Finished"}
              style={[styles.play, audio.phase !== "ready" && { backgroundColor: "rgba(255,255,255,0.25)" }]}
            >
              {audio.loading ? <ActivityIndicator color={colors.primary} /> : audio.phase === "ready" ? <PlayIcon /> : <HeadphonesIcon />}
            </Tap>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.mediaTitle} numberOfLines={1}>
                {audio.loading ? "Loading audio…" : audio.phase === "ready" ? "Tap play when you're ready" : audio.phase === "playing" ? "Listening…" : "Recording finished"}
              </Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${audio.progress * 100}%` }]} />
              </View>
              <View style={styles.subRow}>
                <Text style={styles.mediaSub}>
                  {fmtClock(audio.elapsed)} / {fmtClock(audio.total)}
                </Text>
                {audio.mode === "speech" && audio.phase === "playing" ? (
                  <View style={styles.aiBadge} accessibilityLabel="Playing AI voice">
                    <SoundBars />
                    <Text style={styles.aiBadgeText}>Playing AI Voice</Text>
                  </View>
                ) : null}
              </View>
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

/** Little equalizer so it's obvious sound is playing. */
function SoundBars() {
  const v = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loops = v.map((a, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(a, { toValue: 1, duration: 260 + i * 90, useNativeDriver: true }),
          Animated.timing(a, { toValue: 0.3, duration: 260 + i * 90, useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [v]);
  return (
    <View style={styles.bars}>
      {v.map((a, i) => (
        <Animated.View key={i} style={[styles.soundBar, { transform: [{ scaleY: a }] }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  subRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiBadge: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, backgroundColor: "rgba(250,204,21,0.18)", paddingVertical: 2, paddingHorizontal: 8 },
  aiBadgeText: { fontFamily: fonts.heading, fontSize: 11, color: colors.accentYellow },
  bars: { flexDirection: "row", alignItems: "center", gap: 2, height: 12 },
  soundBar: { width: 3, height: 12, borderRadius: 2, backgroundColor: colors.accentYellow },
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
