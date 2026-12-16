import * as Speech from "expo-speech";
import { Tap } from "@/components/Tap";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import Svg, { Path, Rect } from "react-native-svg";
import { SPEAKING } from "@/content/diagnostic";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { colors, fonts } from "@/theme/tokens";
import { MicIcon, TimerIcon } from "./bandCheckIcons";
import { ExaminerPrompt } from "@/components/cast/ExaminerPrompt";

function fmt(sec: number) {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Records up to 60 seconds with expo-audio. If the microphone is unavailable
 * (denied, or a simulator), it times the attempt without a file so the flow
 * can still be tested; the scorer treats a missing file more strictly.
 */
export function useSpeakingRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const setRecording = useDiagnosticStore((s) => s.setSpeakingRecording);
  const savedDuration = useDiagnosticStore((s) => s.speakingDurationSec);
  const [recording, setRecordingState] = useState(false);
  const [elapsed, setElapsed] = useState(savedDuration);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);
  const usingMic = useRef(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(async () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    const duration = Math.min(SPEAKING.maxSeconds, (Date.now() - startedAt.current) / 1000);
    let uri: string | null = null;
    if (usingMic.current) {
      try {
        await recorder.stop();
        uri = recorder.uri;
      } catch {
        uri = null;
      }
    }
    setRecordingState(false);
    setElapsed(duration);
    setRecording(uri, Math.round(duration * 10) / 10);
  }, [recorder, setRecording]);

  const start = useCallback(async () => {
    setError(null);
    await Speech.stop(); // Kilo stops reading the prompt before the mic opens.
    usingMic.current = false;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (perm.granted) {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        usingMic.current = true;
      } else {
        setError("Microphone access is off. Turn it on in Settings to be scored.");
      }
    } catch {
      setError("Couldn't start the microphone on this device.");
    }
    startedAt.current = Date.now();
    setElapsed(0);
    setRecordingState(true);
    tick.current = setInterval(() => {
      const secs = (Date.now() - startedAt.current) / 1000;
      setElapsed(Math.min(SPEAKING.maxSeconds, secs));
    }, 200);
  }, [recorder]);

  // Auto-stop at the time limit.
  useEffect(() => {
    if (recording && elapsed >= SPEAKING.maxSeconds) void stop();
  }, [recording, elapsed, stop]);

  useEffect(
    () => () => {
      if (tick.current) clearInterval(tick.current);
    },
    [],
  );

  return { recording, elapsed, error, start, stop };
}

export function SpeakingStage({ controls }: { controls: ReturnType<typeof useSpeakingRecorder> }) {
  const { recording, elapsed, error, start, stop } = controls;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!recording) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);

  return (
    <>
      <ExaminerPrompt prompt={SPEAKING.prompt} speak={!recording} listening={recording} />

      <View style={styles.cue}>
        <View style={styles.cueTop}>
          <Text style={styles.cueTitle}>You can talk about:</Text>
          <View style={styles.limitPill}>
            <TimerIcon />
            <Text style={styles.limitText}>Up to 1:00</Text>
          </View>
        </View>
        <View style={{ gap: 16 }}>
          {SPEAKING.cues.map((c) => (
            <View key={c} style={styles.bulletRow}>
              <View style={styles.bullet} />
              <Text style={styles.bulletText}>{c}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.micArea}>
        <View style={styles.micWrap}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
              },
            ]}
          />
          <View style={styles.halo} />
          <Tap
            onPress={() => (recording ? void stop() : void start())}
            accessibilityRole="button"
            accessibilityLabel={recording ? "Stop recording" : "Start recording"}
            style={({ pressed }) => [styles.mic, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
          >
            {recording ? <StopIcon /> : <MicIcon />}
          </Tap>
        </View>
        <Text style={styles.micLabel}>{recording ? "Tap to stop" : elapsed > 0 ? "Tap to record again" : "Tap to start"}</Text>
        <Text style={styles.timer} accessibilityLiveRegion="polite">
          {fmt(elapsed)} / {fmt(SPEAKING.maxSeconds)}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </>
  );
}


function StopIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Rect x="5" y="5" width="14" height="14" rx="3" fill="#FFFFFF" />
    </Svg>
  );
}


const MIC = 92;

/** Figma 1:1079. */
const styles = StyleSheet.create({
  cue: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 16, borderWidth: 1, borderColor: colors.track },
  cueTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cueTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  limitPill: { flexDirection: "row", alignItems: "center", gap: 5, height: 30, backgroundColor: colors.chip, borderRadius: 999, paddingLeft: 8, paddingRight: 12 },
  limitText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: "#242424" },
  bulletRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  bullet: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  bulletText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.textBody },
  micArea: { alignItems: "center", paddingTop: 28 },
  micWrap: { width: MIC + 40, height: MIC + 40, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  ring: { position: "absolute", width: MIC + 40, height: MIC + 40, borderRadius: (MIC + 40) / 2, backgroundColor: colors.primary },
  halo: { position: "absolute", width: MIC + 40, height: MIC + 40, borderRadius: (MIC + 40) / 2, backgroundColor: colors.primaryTint },
  mic: {
    width: MIC,
    height: MIC,
    borderRadius: MIC / 2,
    backgroundColor: colors.inkDeep,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  micLabel: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.1, color: colors.ink },
  timer: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.textSubtle, marginTop: 12 },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.live, textAlign: "center", marginTop: 8 },
});
