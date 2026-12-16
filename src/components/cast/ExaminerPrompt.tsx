import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import * as Speech from "expo-speech";
import Svg, { Path } from "react-native-svg";
import { Tap } from "@/components/Tap";
import { preloadVoices, speakScript, type SpeechHandle } from "@/lib/listeningVoice";
import { colors, fonts } from "@/theme/tokens";
import { Critter } from "./Critter";
import type { Mood } from "./cast";

type Props = {
  /** What Kilo says (shown and read aloud). */
  prompt: string;
  /** Read the prompt aloud when it appears. Off while the student is recording. */
  speak?: boolean;
  /** Hold still and listen (e.g. while the student answers). */
  listening?: boolean;
  mood?: Mood;
  /** Screen-reader label for the replay button. */
  againLabel?: string;
};

/**
 * Kilo as the Speaking examiner: he says each question out loud, with his mouth moving,
 * like the real interview. "Hear again" repeats it. The text stays on screen as well.
 */
export function ExaminerPrompt({ prompt, speak = true, listening = false, mood, againLabel = "Hear the question again" }: Props) {
  const [talking, setTalking] = useState(false);
  const alive = useRef(true);

  const speakRef = useRef(speak);
  speakRef.current = speak;
  const handle = useRef<SpeechHandle | null>(null);

  // speakScript picks the best voice and falls back to the default one if that voice fails.
  const say = useCallback(async () => {
    await preloadVoices();
    // Stop after the await, so overlapping calls each cancel the chain they replace.
    handle.current?.stop();
    if (!alive.current || !speakRef.current) return;
    handle.current = speakScript(prompt, {
      onSpeaker: (name) => alive.current && setTalking(name != null),
      onDone: () => alive.current && setTalking(false),
    });
  }, [prompt]);

  // Says it once when it appears; stops at once when the student starts answering.
  const spoken = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (speak && !spoken.current) {
      spoken.current = true;
      const t = setTimeout(() => void say(), 350);
      return () => clearTimeout(t);
    }
    if (!speak) {
      handle.current?.stop();
      void Speech.stop();
      setTalking(false);
    }
  }, [speak, say]);

  useEffect(
    () => () => {
      alive.current = false;
      handle.current?.stop();
      void Speech.stop();
    },
    [],
  );

  return (
    <View style={styles.row}>
      <Critter who="kilo" size={88} mood={mood ?? (listening ? "listen" : "happy")} talking={talking} gesture={talking ? "explain" : "none"} enter />
      <View style={styles.bubbleWrap}>
        <View style={styles.tail} />
        <View style={styles.bubble}>
          <Text style={styles.text}>{prompt}</Text>
          {speak ? (
            <Tap onPress={() => void say()} accessibilityRole="button" accessibilityLabel={againLabel} hitSlop={8} style={styles.again}>
              <Svg width={14} height={14} viewBox="0 0 24 24">
                <Path d="M4 9v6h4l5 4V5L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Z" fill={colors.primary} />
              </Svg>
              <Text style={styles.againText}>{talking ? "Speaking…" : "Hear again"}</Text>
            </Tap>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  bubbleWrap: { flex: 1, flexDirection: "row", alignItems: "center", marginBottom: 24 },
  tail: { width: 15, height: 15, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }], marginRight: -9, borderRadius: 3 },
  bubble: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  text: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 22, color: colors.ink },
  again: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  againText: { fontFamily: fonts.heading, fontSize: 13, color: colors.primary },
});
