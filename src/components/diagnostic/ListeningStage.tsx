import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { LISTENING } from "@/content/diagnostic";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { resetPlaybackRouting } from "@/lib/audioMode";
import { cacheRecording, humanRecordingFor } from "@/lib/listeningAudioCache";
import { estimateSeconds, preloadVoices, speakScript, type SpeechHandle } from "@/lib/listeningVoice";
import { TalkingScene } from "@/components/cast/TalkingScene";
import { buildTimeline } from "@/lib/scriptTimeline";
import { colors, fonts } from "@/theme/tokens";
import { LockIcon } from "./bandCheckIcons";
import { QuestionBlock } from "./QuestionBlock";

/**
 * Plays the tour exactly once: no pause, no seek, no replay. With no bundled
 * audio file the tour's own script is read by the AI voice (never another test's script).
 */
function useSinglePlay() {
  const started = useDiagnosticStore((s) => s.listeningStarted);
  const finished = useDiagnosticStore((s) => s.listeningFinished);
  const startListening = useDiagnosticStore((s) => s.startListening);
  const finishListening = useDiagnosticStore((s) => s.finishListening);

  // The human-voice (Azure) recording once it's on the phone; until then the bundled one, so Play is always instant.
  const [human] = useState(() => {
    const h = humanRecordingFor("diagnostic-library", LISTENING.transcript);
    if (h && !h.local) void cacheRecording(h.uri);
    return h?.local ? h.uri : null;
  });
  const player = useAudioPlayer(human ? { uri: human } : (LISTENING.audio ?? undefined));
  const status = useAudioPlayerStatus(player);
  const [simulatedElapsed, setSimulatedElapsed] = useState(0);
  const [ttsTalking, setTtsTalking] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const hasAudio = human != null || LISTENING.audio != null;
  const speechSeconds = estimateSeconds(LISTENING.transcript);
  const speech = useRef<SpeechHandle | null>(null);
  const total = hasAudio ? Math.max(1, status.duration || 1) : speechSeconds;
  const elapsed = finished ? total : hasAudio ? status.currentTime : simulatedElapsed;

  useEffect(() => {
    if (hasAudio && started && status.didJustFinish) finishListening();
  }, [hasAudio, started, status.didJustFinish, finishListening]);

  useEffect(() => {
    if (!hasAudio) void preloadVoices();
    return () => {
      if (timer.current) clearInterval(timer.current);
      speech.current?.stop();
    };
  }, [hasAudio]);

  const play = async () => {
    if (started) return; // single-play lock
    startListening();
    await resetPlaybackRouting();
    if (hasAudio) {
      try {
        player.play();
      } catch {
        finishListening();
      }
      return;
    }
    const t0 = Date.now();
    const stopAll = () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setSimulatedElapsed(speechSeconds);
      finishListening();
    };
    speech.current = speakScript(LISTENING.transcript, { onDone: stopAll, onSpeaker: (sp) => setTtsTalking(sp != null) });
    timer.current = setInterval(() => {
      const secs = (Date.now() - t0) / 1000;
      // Safety net if the speech engine never reports "done".
      if (secs >= speechSeconds * 2.5) {
        speech.current?.stop();
        stopAll();
      } else setSimulatedElapsed(Math.min(secs, speechSeconds * 0.98));
    }, 250);
  };

  return { started, finished, play, progress: Math.min(1, elapsed / total), elapsed, total, aiVoice: !hasAudio, ttsTalking };
}

export function ListeningStage() {
  const questionIndex = useDiagnosticStore((s) => s.questionIndex);
  const answers = useDiagnosticStore((s) => s.listeningAnswers);
  const answer = useDiagnosticStore((s) => s.answerListening);
  const { started, finished, play, progress, elapsed, total, aiVoice, ttsTalking } = useSinglePlay();
  const timeline = useMemo(() => buildTimeline("diagnostic-library", LISTENING.transcript), []);
  const q = LISTENING.questions[questionIndex];

  return (
    <>
      <TalkingScene
        timeline={timeline}
        phase={!started ? "ready" : finished ? "done" : "playing"}
        // One speaker: talking the whole time on a recording, sentence by sentence on the phone voice.
        speaker={started && !finished && (!aiVoice || ttsTalking) ? (timeline.speakers[0] ?? null) : null}
        progress={progress}
        elapsedLabel={`${fmt(elapsed)} / ${fmt(total)}`}
        aiVoice={aiVoice}
        onPlay={() => void play()}
      />

      {!started ? (
        <View style={styles.lockRow}>
          <LockIcon />
          <Text style={styles.lockText}>Read the questions first. Answers unlock on play.</Text>
        </View>
      ) : null}

      {q ? (
        <QuestionBlock
          index={questionIndex}
          total={LISTENING.questions.length}
          prompt={q.prompt}
          options={q.options}
          selected={answers[questionIndex] ?? null}
          onSelect={(i) => answer(questionIndex, i)}
          disabled={!started}
        />
      ) : null}
    </>
  );
}


function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${`${s % 60}`.padStart(2, "0")}`;
}

/** Figma 1:417 audio card. */
const styles = StyleSheet.create({
  mediaShadow: {
    marginHorizontal: -1.5,
    borderRadius: 24,
    backgroundColor: "#0C0D0E",
    shadowColor: "#1A3A8F",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  media: { aspectRatio: 345 / 217, borderRadius: 24, overflow: "hidden", justifyContent: "space-between", paddingTop: 13, paddingBottom: 13, paddingLeft: 11, paddingRight: 11 },
  mediaTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  oncePill: { flexDirection: "row", alignItems: "center", gap: 6, height: 28, backgroundColor: "#FFCF3F", borderRadius: 14, paddingLeft: 8, paddingRight: 12 },
  onceText: { fontFamily: fonts.headingMedium, fontSize: 12, letterSpacing: -0.24, color: colors.inkDeep },
  durationPill: { flexDirection: "row", alignItems: "center", gap: 5, height: 28, backgroundColor: "rgba(255,255,255,0.32)", borderRadius: 14, paddingLeft: 10, paddingRight: 12 },
  durationText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: "#FFFFFF" },
  player: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 6,
    minHeight: 72,
    backgroundColor: "rgba(255,255,255,0.32)",
    borderRadius: 20,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 16,
  },
  playBtn: { width: 42, height: 42, borderRadius: 26, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  playerTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: "#FFFFFF" },
  playerSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: "rgba(255,255,255,0.85)" },
  playerTrack: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)", overflow: "hidden" },
  playerFill: { height: 4, borderRadius: 2, backgroundColor: "#FFFFFF" },
  lockRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  lockText: { flex: 1, fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, letterSpacing: -0.2, color: colors.textBody },
});
