import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import type { ListeningSet } from "@/content/diagnostic";
import { useDiagnosticSets, useDiagnosticStore } from "@/store/useDiagnosticStore";
import { resetPlaybackRouting } from "@/lib/audioMode";
import { advanceListeningTurn, cacheRecording, humanRecordingFor, listeningTurn } from "@/lib/listeningAudioCache";
import { estimateSeconds, preloadVoices, speakScript, type SpeechHandle } from "@/lib/listeningVoice";
import { CoverImage } from "@/components/CoverImage";
import { colors, fonts } from "@/theme/tokens";
import { HeadphonesIcon, LockIcon, OnceInfoIcon, PlayIcon } from "./bandCheckIcons";
import { QuestionBlock } from "./QuestionBlock";

const bg = require("../../../assets/images/diagnostic-listening-bg.jpg");

/**
 * Plays the tour exactly once: no pause, no seek, no replay. With no bundled
 * audio file the tour's own script is read by the AI voice (never another test's script).
 */
function useSinglePlay(LISTENING: ListeningSet) {
  const started = useDiagnosticStore((s) => s.listeningStarted);
  const finished = useDiagnosticStore((s) => s.listeningFinished);
  const startListening = useDiagnosticStore((s) => s.startListening);
  const finishListening = useDiagnosticStore((s) => s.finishListening);

  // The human-voice (Azure) recording once it's on the phone; until then the bundled one, so Play is always instant.
  const [human] = useState(() => {
    const h = humanRecordingFor(LISTENING.id, LISTENING.transcript);
    if (h && !h.local) void cacheRecording(h.uri);
    return h?.local ? h.uri : null;
  });
  const player = useAudioPlayer(human ? { uri: human } : (LISTENING.audio ?? undefined));
  const status = useAudioPlayerStatus(player);
  const [simulatedElapsed, setSimulatedElapsed] = useState(0);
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
    const turn = listeningTurn(LISTENING.id);
    advanceListeningTurn(LISTENING.id, LISTENING.transcript); // a retake hears another accent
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
    speech.current = speakScript(LISTENING.transcript, { onDone: stopAll, voiceTurn: turn });
    timer.current = setInterval(() => {
      const secs = (Date.now() - t0) / 1000;
      // Safety net if the speech engine never reports "done".
      if (secs >= speechSeconds * 2.5) {
        speech.current?.stop();
        stopAll();
      } else setSimulatedElapsed(Math.min(secs, speechSeconds * 0.98));
    }, 250);
  };

  return { started, finished, play, progress: Math.min(1, elapsed / total) };
}

export function ListeningStage() {
  const questionIndex = useDiagnosticStore((s) => s.questionIndex);
  const answers = useDiagnosticStore((s) => s.listeningAnswers);
  const answer = useDiagnosticStore((s) => s.answerListening);
  const LISTENING = useDiagnosticSets().listening;
  const { started, finished, play, progress } = useSinglePlay(LISTENING);
  const q = LISTENING.questions[questionIndex];

  return (
    <>
      <View style={styles.mediaShadow}>
        <View style={styles.media}>
          <CoverImage source={bg} />
          <LinearGradient colors={["rgba(12,13,14,0)", "rgba(12,13,14,1)"]} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.mediaTop}>
            <View style={styles.oncePill}>
              <OnceInfoIcon />
              <Text style={styles.onceText}>Plays only once</Text>
            </View>
            <View style={styles.durationPill}>
              <HeadphonesIcon />
              <Text style={styles.durationText}>{LISTENING.durationLabel}</Text>
            </View>
          </View>
          <View style={styles.player}>
            <Pressable
              onPress={() => void play()}
              disabled={started}
              accessibilityRole="button"
              accessibilityLabel={started ? (finished ? "Audio finished" : "Audio playing") : "Play audio. It plays only once."}
              style={styles.playBtn}
            >
              {started ? <Wave active={!finished} /> : <PlayIcon />}
            </Pressable>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.playerTitle}>{LISTENING.title}</Text>
              <Text style={styles.playerSub}>{finished ? "Audio finished · answer the questions" : started ? "Playing…" : LISTENING.subtitle}</Text>
              {started ? (
                <View style={styles.playerTrack}>
                  <View style={[styles.playerFill, { width: `${progress * 100}%` }]} />
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>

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


function Wave({ active }: { active: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2.5, opacity: active ? 1 : 0.5 }}>
      {[8, 14, 18, 12, 6].map((h, i) => (
        <View key={i} style={{ width: 3, height: h, borderRadius: 1.5, backgroundColor: colors.primary }} />
      ))}
    </View>
  );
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
