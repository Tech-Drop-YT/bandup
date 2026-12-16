import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Speech from "expo-speech";
import { Button } from "@/components/Button";
import { LockIcon } from "@/components/diagnostic/bandCheckIcons";
import { TalkingScene } from "@/components/cast/TalkingScene";
import { buildTimeline, speakerAt } from "@/lib/scriptTimeline";
import type { FullTest } from "@/content/practiceTests";
import { resetPlaybackRouting } from "@/lib/audioMode";
import { estimateSeconds, preloadVoices, speakScript, type SpeechHandle } from "@/lib/listeningVoice";
import { bundledListeningAudio } from "@/content/listening/audio";
import { cacheRecording, humanRecordingFor } from "@/lib/listeningAudioCache";
import { colors, fonts } from "@/theme/tokens";
import { ObjectiveQuestions } from "./ObjectiveQuestions";
import { TestShell, confirmLeave, fmtClock, useCountdown } from "./TestShell";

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
  const asset = bundledListeningAudio(test.id, test.transcript);
  const [remoteFailed, setRemoteFailed] = useState(false);
  const url = human && !(remoteFailed && !human.local) ? human.uri : null;
  const player = useAudioPlayer(url ? { uri: url } : asset);
  const status = useAudioPlayerStatus(player);
  const [phase, setPhase] = useState<Phase>("ready");
  const [source, setSource] = useState<Source>(human || asset != null ? "file" : test.transcript ? "speech" : "timer");
  const [simElapsed, setSimElapsed] = useState(0);
  /** Phone-voice mode: which speaker is reading right now (null between sentences). */
  const [ttsSpeaker, setTtsSpeaker] = useState<number | null>(null);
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
      onStart: () => console.log("[listening] AI voice started"),
      onSpeaker: setTtsSpeaker,
      onDone: () => {
        setTtsSpeaker(null);
        finish();
      },
    });
  }, [test.transcript, finish]);

  const play = async () => {
    if (phase !== "ready" || loading) return; // single-play lock
    setPhase("playing");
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
  return { phase, play, progress: Math.min(1, elapsed / total), total, elapsed, mode: source, loading, ttsSpeaker };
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
  const timeline = useMemo(() => buildTimeline(test.id, test.transcript ?? ""), [test.id, test.transcript]);
  // Recording: who talks follows the script's turns along the timeline. Phone voice: it tells us.
  const speaker =
    audio.phase !== "playing"
      ? null
      : audio.mode === "speech"
        ? audio.ttsSpeaker == null
          ? null
          : (timeline.speakers[audio.ttsSpeaker] ?? timeline.speakers[0] ?? null)
        : (speakerAt(timeline, audio.progress) ?? (timeline.speakers.length === 1 ? timeline.speakers[0] : null));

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
      <TalkingScene
        timeline={timeline}
        phase={audio.phase}
        speaker={speaker}
        progress={audio.progress}
        elapsedLabel={`${fmtClock(audio.elapsed)} / ${fmtClock(audio.total)}`}
        loading={audio.loading}
        aiVoice={audio.mode === "speech"}
        onPlay={() => void audio.play()}
      />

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
  lockNote: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.chip },
  lockText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
});
