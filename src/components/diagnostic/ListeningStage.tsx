import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import Svg, { Path, Rect } from "react-native-svg";
import { LISTENING } from "@/content/diagnostic";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { QuestionBlock } from "./QuestionBlock";

const bg = require("../../../assets/images/diagnostic-listening-bg.jpg");

/**
 * Plays the tour exactly once: no pause, no seek, no replay. With no bundled
 * audio file it simulates a short clip so QA is never blocked.
 */
function useSinglePlay() {
  const started = useDiagnosticStore((s) => s.listeningStarted);
  const finished = useDiagnosticStore((s) => s.listeningFinished);
  const startListening = useDiagnosticStore((s) => s.startListening);
  const finishListening = useDiagnosticStore((s) => s.finishListening);

  const player = useAudioPlayer(LISTENING.audio ?? undefined);
  const status = useAudioPlayerStatus(player);
  const [simulatedElapsed, setSimulatedElapsed] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const hasAudio = LISTENING.audio != null;
  const total = hasAudio ? Math.max(1, status.duration || 1) : LISTENING.simulatedSeconds;
  const elapsed = finished ? total : hasAudio ? status.currentTime : simulatedElapsed;

  useEffect(() => {
    if (hasAudio && started && status.didJustFinish) finishListening();
  }, [hasAudio, started, status.didJustFinish, finishListening]);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const play = () => {
    if (started) return; // single-play lock
    startListening();
    if (hasAudio) {
      try {
        player.play();
      } catch {
        finishListening();
      }
      return;
    }
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const secs = (Date.now() - t0) / 1000;
      if (secs >= LISTENING.simulatedSeconds) {
        if (timer.current) clearInterval(timer.current);
        setSimulatedElapsed(LISTENING.simulatedSeconds);
        finishListening();
      } else {
        setSimulatedElapsed(secs);
      }
    }, 200);
  };

  return { started, finished, play, progress: Math.min(1, elapsed / total) };
}

export function ListeningStage() {
  const questionIndex = useDiagnosticStore((s) => s.questionIndex);
  const answers = useDiagnosticStore((s) => s.listeningAnswers);
  const answer = useDiagnosticStore((s) => s.answerListening);
  const { started, finished, play, progress } = useSinglePlay();
  const q = LISTENING.questions[questionIndex];

  return (
    <>
      <View style={styles.media}>
        <Image source={bg} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
        <LinearGradient colors={["rgba(5,12,38,0)", "rgba(5,12,38,0.55)"]} style={StyleSheet.absoluteFill} />
        <View style={styles.mediaTop}>
          <View style={styles.oncePill}>
            <InfoIcon />
            <Text style={styles.onceText}>Plays only once</Text>
          </View>
          <View style={styles.durationPill}>
            <HeadphonesIcon />
            <Text style={styles.durationText}>{LISTENING.durationLabel}</Text>
          </View>
        </View>
        <View style={styles.player}>
          <Pressable
            onPress={play}
            disabled={started}
            accessibilityRole="button"
            accessibilityLabel={started ? (finished ? "Audio finished" : "Audio playing") : "Play audio. It plays only once."}
            style={styles.playBtn}
          >
            {started ? <Wave active={!finished} /> : <PlayIcon />}
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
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

function PlayIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 14 14">
      <Path d="M3.5 1.8v10.4c0 .6.7 1 1.2.6l8-5.2c.5-.3.5-1 0-1.3l-8-5.2c-.5-.3-1.2 0-1.2.7z" fill={colors.textPrimary} />
    </Svg>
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

function InfoIcon() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z" stroke="#422006" strokeWidth={2.2} />
      <Path d="M12 11v6M12 7.5v.5" stroke="#422006" strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

function HeadphonesIcon() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Path d="M4 15v-3a8 8 0 0 1 16 0v3" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" />
      <Rect x="3" y="14" width="5" height="7" rx="2" fill="#FFFFFF" />
      <Rect x="16" y="14" width="5" height="7" rx="2" fill="#FFFFFF" />
    </Svg>
  );
}

function LockIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
      <Rect x="4" y="10" width="16" height="11" rx="2.5" fill={colors.textPrimary} />
      <Path d="M8 10V7a4 4 0 1 1 8 0v3" stroke={colors.textPrimary} strokeWidth={2.2} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  media: { aspectRatio: 345 / 217, borderRadius: radius.card, overflow: "hidden", justifyContent: "space-between", padding: 12, backgroundColor: "#3B3029" },
  mediaTop: { flexDirection: "row", justifyContent: "space-between" },
  oncePill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.accentYellow, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  onceText: { fontFamily: fonts.heading, fontSize: 12, color: "#422006" },
  durationPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(5,12,38,0.7)", borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  durationText: { fontFamily: fonts.heading, fontSize: 12, color: "#FFFFFF" },
  player: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderColor: "rgba(255,255,255,0.25)",
    borderWidth: 1,
    borderRadius: 18,
    padding: 10,
  },
  playBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingLeft: 2 },
  playerTitle: { fontFamily: fonts.heading, fontSize: 16, color: "#FFFFFF" },
  playerSub: { fontFamily: fonts.body, fontSize: 12, color: "rgba(255,255,255,0.85)" },
  playerTrack: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)", marginTop: 6, overflow: "hidden" },
  playerFill: { height: 4, borderRadius: 2, backgroundColor: "#FFFFFF" },
  lockRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: -6 },
  lockText: { fontFamily: fonts.body, fontSize: 13, color: colors.textBody },
});
