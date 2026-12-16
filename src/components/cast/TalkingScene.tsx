import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Ellipse, Path } from "react-native-svg";
import Animated, { FadeIn, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { Tap } from "@/components/Tap";
import { speakerLabel, type Timeline } from "@/lib/scriptTimeline";
import { colors, fonts } from "@/theme/tokens";
import { Critter } from "./Critter";
import { CAST } from "./cast";

type Phase = "ready" | "playing" | "done";

type Props = {
  timeline: Timeline;
  phase: Phase;
  /** Who is talking right now (a timeline speaker), or null between turns. */
  speaker: string | null;
  progress: number;
  elapsedLabel: string;
  loading?: boolean;
  /** The phone's own voice is reading the script (no recording available). */
  aiVoice?: boolean;
  onPlay: () => void;
};

const STAGE_H = 236;

/**
 * The Listening recording as a little scene: the speakers stand on a stage, the one talking
 * moves their mouth and gestures, the other looks over and nods. Play once, no pause.
 */
export function TalkingScene({ timeline, phase, speaker, progress, elapsedLabel, loading, aiVoice, onPlay }: Props) {
  const shown = timeline.speakers.slice(0, 3);
  const pair = shown.length >= 2;
  const size = shown.length >= 3 ? 100 : pair ? 128 : 156;
  const active = phase === "playing" ? speaker : null;
  const bubbleFor = phase === "playing" ? active : shown[0];

  return (
    <View style={styles.wrap}>
      <LinearGradient colors={["#EAF1FF", "#DCE7FF"]} style={styles.stage}>
        <Svg width="100%" height={60} viewBox="0 0 360 60" preserveAspectRatio="none" style={styles.floor}>
          <Path d="M0 24 Q180 0 360 24 V60 H0 Z" fill="#C9D8FB" />
          <Ellipse cx={180} cy={60} rx={170} ry={14} fill="#B8CBF7" />
        </Svg>

        <View style={styles.onceRow}>
          <Svg width={12} height={12} viewBox="0 0 12 12">
            <Path d="M6 1a5 5 0 1 0 0 10A5 5 0 0 0 6 1Zm0 2.6v3.2M6 8.6v.1" stroke={colors.ink} strokeWidth={1.5} strokeLinecap="round" fill="none" />
          </Svg>
          <Text style={styles.once}>Plays once · no pause, no replay</Text>
        </View>

        <View style={[styles.cast, pair ? { justifyContent: "space-between", paddingHorizontal: 14 } : { justifyContent: "center" }]}>
          {shown.map((s, i) => {
            const who = timeline.cast[s];
            const talking = active === s;
            const other = pair && active != null && active !== s;
            const mood = phase === "done" ? "happy" : talking ? "happy" : other ? "listen" : phase === "ready" ? "calm" : "listen";
            return (
              <View key={s} style={{ alignItems: "center" }}>
                {bubbleFor === s ? (
                  <Bubble key={`${s}-${phase}`} name={speakerLabel(s === "narrator" ? CAST[who].name : s)} talking={talking} phase={phase} flip={pair && i === shown.length - 1} />
                ) : (
                  <View style={{ height: 34 }} />
                )}
                <Critter
                  who={who}
                  size={size}
                  mood={mood}
                  talking={talking}
                  gesture={phase === "done" ? "wave" : talking ? "explain" : "none"}
                  // Listeners look at whoever is talking; the two face each other a little.
                  lookX={pair ? lookToward(i, shown.indexOf(active ?? ""), shown.length) : 0}
                  tilt={other ? lookToward(i, shown.indexOf(active ?? ""), shown.length) * 3 : 0}
                  enter
                />
              </View>
            );
          })}
        </View>
      </LinearGradient>

      <View style={styles.controls}>
        <Tap
          onPress={onPlay}
          disabled={phase !== "ready" || loading}
          accessibilityRole="button"
          accessibilityLabel={loading ? "Loading audio" : phase === "ready" ? "Play the recording. It plays once." : phase === "playing" ? "Playing" : "Finished"}
          style={[styles.play, phase !== "ready" && { backgroundColor: colors.chip }]}
        >
          {loading ? (
            <ActivityIndicator color={colors.white} />
          ) : phase === "ready" ? (
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="#FFFFFF" />
            </Svg>
          ) : phase === "playing" ? (
            <Bars color={colors.primary} />
          ) : (
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={colors.success} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          )}
        </Tap>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>
              {loading ? "Getting the recording ready…" : phase === "ready" ? "Tap play when you're ready" : phase === "playing" ? "Listen carefully…" : "Recording finished"}
            </Text>
            <Text style={styles.time}>{elapsedLabel}</Text>
          </View>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.min(1, progress) * 100}%` }]} />
          </View>
          {aiVoice && phase === "playing" ? <Text style={styles.aiNote}>Read by your phone's voice (no recording yet)</Text> : null}
        </View>
      </View>
    </View>
  );
}

/** -1..1: which way character i looks, toward whoever talks (or toward the middle when nobody does). */
function lookToward(i: number, talker: number, count: number): number {
  const target = talker >= 0 && talker !== i ? talker : (count - 1) / 2;
  return target === i ? 0 : target > i ? 0.8 : -0.8;
}

/** Speech bubble over the speaker: their name and moving sound bars while they talk. */
function Bubble({ name, talking, phase, flip }: { name: string; talking: boolean; phase: Phase; flip: boolean }) {
  const text = phase === "ready" ? "Ready when you are" : phase === "done" ? "That's all. Check your answers!" : name;
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.bubbleWrap}>
      <View style={styles.bubble}>
        {talking ? <Bars color={colors.primary} small /> : null}
        <Text style={styles.bubbleText} numberOfLines={1}>
          {text}
        </Text>
      </View>
      <View style={[styles.bubbleTail, flip ? { right: 26 } : { left: 26 }]} />
    </Animated.View>
  );
}

function Bars({ color, small }: { color: string; small?: boolean }) {
  return (
    <View style={[styles.bars, small && { height: 10 }]}>
      {[0, 1, 2, 3].map((i) => (
        <Bar key={i} i={i} color={color} small={small} />
      ))}
    </View>
  );
}

function Bar({ i, color, small }: { i: number; color: string; small?: boolean }) {
  const v = useSharedValue(0.3);
  useEffect(() => {
    v.value = withDelay(i * 70, withRepeat(withSequence(withTiming(1, { duration: 220 + i * 60 }), withTiming(0.3, { duration: 220 + i * 60 })), -1));
    return () => cancelAnimation(v);
  }, [i, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: v.value }] }));
  return <Animated.View style={[styles.bar1, small ? { height: 10, width: 2.5 } : null, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 24, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.track },
  stage: { height: STAGE_H, justifyContent: "flex-end" },
  floor: { position: "absolute", left: 0, right: 0, bottom: 0 },
  onceRow: { position: "absolute", top: 12, left: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  once: { fontFamily: fonts.heading, fontSize: 12, color: colors.ink },
  cast: { flexDirection: "row", alignItems: "flex-end", marginBottom: -8 },
  bubbleWrap: { height: 34, justifyContent: "flex-start", alignSelf: "stretch", alignItems: "center", marginBottom: 2 },
  bubble: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surface, borderRadius: 14, paddingVertical: 5, paddingHorizontal: 10, maxWidth: 200, shadowColor: colors.ink, shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  bubbleText: { fontFamily: fonts.heading, fontSize: 13, lineHeight: 16, color: colors.ink },
  bubbleTail: { position: "absolute", bottom: 4, width: 10, height: 10, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }] },
  controls: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flex: 1, fontFamily: fonts.heading, fontSize: 15, color: colors.ink },
  time: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textSecondary },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.chip, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  aiNote: { fontFamily: fonts.body, fontSize: 11, color: colors.textSubtle },
  bars: { flexDirection: "row", alignItems: "center", gap: 3, height: 18 },
  bar1: { width: 3.5, height: 18, borderRadius: 2 },
});
