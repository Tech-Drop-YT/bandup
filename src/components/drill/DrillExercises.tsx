/**
 * Fix-it drill exercise views. Each is controlled: the lesson screen owns the answer state,
 * and `checked` locks the view and colours right and wrong choices.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { File } from "expo-file-system";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { MicIcon, SpeakerIcon } from "@/components/icons";
import { Tap } from "@/components/Tap";
import { resetPlaybackRouting } from "@/lib/audioMode";
import { BackendError, checkSpeech, type SpeechCheck } from "@/lib/backend";
import { speakScript, type SpeechHandle } from "@/lib/listeningVoice";
import type { BuildExercise, ChooseExercise, GapExercise, ListenExercise, MatchExercise, SayExercise, TapFixExercise } from "@/lib/drills/types";
import { colors, fonts, radius } from "@/theme/tokens";

type Mark = "idle" | "selected" | "right" | "wrong";

function markStyle(mark: Mark) {
  if (mark === "selected") return { borderColor: colors.primary, backgroundColor: colors.primaryTint };
  if (mark === "right") return { borderColor: colors.success, backgroundColor: colors.successTint };
  if (mark === "wrong") return { borderColor: colors.error, backgroundColor: colors.errorTint };
  return null;
}

function markText(mark: Mark) {
  if (mark === "selected") return { color: colors.primaryDark };
  if (mark === "right") return { color: colors.successDeep };
  if (mark === "wrong") return { color: colors.errorDeep };
  return null;
}

/** A tappable answer tile with a 3px lip, like the app's buttons. */
function Tile({ label, mark, onPress, disabled, wide, ghost }: { label: string; mark: Mark; onPress: () => void; disabled?: boolean; wide?: boolean; ghost?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: mark === "selected", disabled }} style={wide ? { alignSelf: "stretch" } : undefined}>
      {({ pressed }) => (
        <View style={[styles.tileLip, mark !== "idle" && { backgroundColor: markStyle(mark)!.borderColor }, ghost && styles.ghostLip, { paddingBottom: pressed && !disabled ? 0 : 3, marginTop: pressed && !disabled ? 3 : 0 }]}>
          <View style={[styles.tile, wide && styles.tileWide, markStyle(mark), ghost && styles.ghost]}>
            <Text style={[wide ? styles.tileTextWide : styles.tileText, markText(mark), ghost && { color: "transparent" }]}>{label}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** Speaker button that reads `text` with the phone's best English voice. */
export function HearButton({ text, size = 44 }: { text: string; size?: number }) {
  const handle = useRef<SpeechHandle | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => handle.current?.stop(), []);
  const play = async () => {
    handle.current?.stop();
    if (playing) {
      setPlaying(false);
      return;
    }
    await resetPlaybackRouting();
    setPlaying(true);
    handle.current = speakScript(text, { onDone: () => setPlaying(false) });
  };
  return (
    <Tap onPress={() => void play()} accessibilityRole="button" accessibilityLabel={playing ? "Stop" : "Hear it"} hitSlop={6} style={[styles.hear, { width: size, height: size, borderRadius: size / 2 }, playing && { backgroundColor: colors.primary }]}>
      <SpeakerIcon size={size * 0.48} color={playing ? colors.white : colors.primary} />
    </Tap>
  );
}

// ---------------------------------------------------------------------------
// Choose
// ---------------------------------------------------------------------------
export function ChooseView({ ex, value, onChange, checked }: { ex: ChooseExercise; value: number | null; onChange: (i: number) => void; checked: boolean }) {
  return (
    <View style={{ gap: 14 }}>
      {ex.question ? (
        <View style={styles.questionCard}>
          <Text style={styles.question}>{ex.question}</Text>
        </View>
      ) : null}
      <View style={{ gap: 10 }}>
        {ex.options.map((o, i) => {
          let mark: Mark = value === i ? "selected" : "idle";
          if (checked) mark = i === ex.answer ? "right" : value === i ? "wrong" : "idle";
          return <Tile key={`${i}-${o}`} label={o} mark={mark} wide disabled={checked} onPress={() => onChange(i)} />;
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Gap
// ---------------------------------------------------------------------------
export function GapView({ ex, value, onChange, checked }: { ex: GapExercise; value: number | null; onChange: (i: number) => void; checked: boolean }) {
  const filled = value != null ? ex.options[value] : null;
  const gapMark: Mark = !checked ? (filled ? "selected" : "idle") : value === ex.answer ? "right" : "wrong";
  const glued = /^[.,;:!?]/.test(ex.after);
  return (
    <View style={{ gap: 22 }}>
      <View style={styles.questionCard}>
        <Text style={styles.sentence}>
          {ex.before ? `${ex.before} ` : ""}
          <Text style={[styles.gap, gapMark === "idle" && styles.gapEmpty, markText(gapMark)]}>{filled ?? "      "}</Text>
          {ex.after ? `${glued ? "" : " "}${ex.after}` : ""}
        </Text>
      </View>
      <View style={styles.wrap}>
        {ex.options.map((o, i) => {
          let mark: Mark = value === i ? "selected" : "idle";
          if (checked) mark = i === ex.answer ? "right" : value === i ? "wrong" : "idle";
          return <Tile key={`${i}-${o}`} label={o} mark={mark} disabled={checked} onPress={() => onChange(i)} />;
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Tap the mistake, then fix it
// ---------------------------------------------------------------------------
export type TapFixValue = { tapped: number | null; fix: number | null };

export function TapFixView({ ex, value, onChange, checked }: { ex: TapFixExercise; value: TapFixValue; onChange: (v: TapFixValue) => void; checked: boolean }) {
  return (
    <View style={{ gap: 22 }}>
      <View style={[styles.questionCard, styles.wrap]}>
        {ex.tokens.map((t, i) => {
          let mark: Mark = value.tapped === i ? "selected" : "idle";
          if (checked) mark = i === ex.wrongIndex ? (value.tapped === i ? "right" : "wrong") : value.tapped === i ? "wrong" : "idle";
          return (
            <Pressable key={i} onPress={() => onChange({ tapped: i, fix: value.fix })} disabled={checked} accessibilityRole="button" accessibilityLabel={`Word: ${t}`} hitSlop={2}>
              <View style={[styles.word, markStyle(mark)]}>
                <Text style={[styles.wordText, markText(mark)]}>{t}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {value.tapped != null || checked ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>Replace it with</Text>
          <View style={styles.wrap}>
            {ex.options.map((o, i) => {
              let mark: Mark = value.fix === i ? "selected" : "idle";
              if (checked) mark = i === ex.answer ? "right" : value.fix === i ? "wrong" : "idle";
              return <Tile key={`${i}-${o}`} label={o} mark={mark} disabled={checked} onPress={() => onChange({ tapped: value.tapped, fix: i })} />;
            })}
          </View>
        </View>
      ) : (
        <Text style={styles.hint}>Tap the word that's wrong.</Text>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Build the sentence from tiles
// ---------------------------------------------------------------------------
export function bankFor(ex: BuildExercise): string[] {
  return [...ex.answer, ...ex.extra];
}

export function BuildView({ ex, bank, value, onChange, checked, correct }: { ex: BuildExercise; bank: string[]; value: number[]; onChange: (v: number[]) => void; checked: boolean; correct: boolean }) {
  const mark: Mark = checked ? (correct ? "right" : "wrong") : "idle";
  return (
    <View style={{ gap: 22 }}>
      <View style={[styles.answerLine, markStyle(mark)]}>
        {value.length === 0 ? <Text style={styles.hint}>Tap the words in order</Text> : null}
        {value.map((bi, pos) => (
          <Tile key={`${bi}-${pos}`} label={bank[bi]} mark="idle" disabled={checked} onPress={() => onChange(value.filter((_, k) => k !== pos))} />
        ))}
      </View>
      <View style={[styles.wrap, { justifyContent: "center" }]}>
        {bank.map((w, i) => {
          const used = value.includes(i);
          return <Tile key={`${i}-${w}`} label={w} mark="idle" ghost={used} disabled={checked || used} onPress={() => onChange([...value, i])} />;
        })}
      </View>
      {checked && !correct ? <Text style={styles.hint}>Answer: {ex.answer.join(" ")}</Text> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Match pairs (synonyms, collocations)
// ---------------------------------------------------------------------------
export type MatchValue = { matched: number[]; left: number | null; right: number | null; misses: number; flash: [number, number] | null };
export const EMPTY_MATCH: MatchValue = { matched: [], left: null, right: null, misses: 0, flash: null };

/** Right-column order for a match exercise (stable per exercise). */
function rightOrder(n: number, seed: string): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  for (let i = n - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  // Never leave every pair straight across.
  if (n > 1 && idx.every((v, i) => v === i)) idx.push(idx.shift()!);
  return idx;
}

export function MatchView({ ex, value, onChange, checked }: { ex: MatchExercise; value: MatchValue; onChange: (v: MatchValue) => void; checked: boolean }) {
  const order = useMemo(() => rightOrder(ex.pairs.length, ex.id), [ex.id, ex.pairs.length]);
  useEffect(() => {
    if (!value.flash) return;
    const t = setTimeout(() => onChange({ ...value, flash: null }), 650);
    return () => clearTimeout(t);
  }, [value, onChange]);

  const tryPair = (left: number | null, right: number | null) => {
    if (left == null || right == null) return onChange({ ...value, left, right, flash: null });
    if (left === right) return onChange({ ...value, matched: [...value.matched, left], left: null, right: null, flash: null });
    onChange({ ...value, left: null, right: null, misses: value.misses + 1, flash: [left, right] });
  };

  const markFor = (side: 0 | 1, i: number): Mark => {
    if (value.matched.includes(i)) return "right";
    if (value.flash && value.flash[side] === i) return "wrong";
    if ((side === 0 ? value.left : value.right) === i) return "selected";
    return "idle";
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1, gap: 10 }}>
          {ex.pairs.map((p, i) => (
            <Tile key={`l-${i}`} label={p[0]} wide mark={markFor(0, i)} disabled={checked || value.matched.includes(i)} onPress={() => tryPair(i, value.right)} />
          ))}
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          {order.map((i) => (
            <Tile key={`r-${i}`} label={ex.pairs[i][1]} wide mark={markFor(1, i)} disabled={checked || value.matched.includes(i)} onPress={() => tryPair(value.left, i)} />
          ))}
        </View>
      </View>
      <Text style={styles.hint}>{value.matched.length === ex.pairs.length ? "All matched!" : "Tap one on the left, then its partner on the right."}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Listen and pick
// ---------------------------------------------------------------------------
export function ListenView({ ex, value, onChange, checked }: { ex: ListenExercise; value: number | null; onChange: (i: number) => void; checked: boolean }) {
  return (
    <View style={{ gap: 18 }}>
      <View style={[styles.questionCard, { alignItems: "center", gap: 12 }]}>
        <HearButton text={ex.audio} size={76} />
        <Text style={styles.hint}>{checked ? `"${ex.audio}"` : "Tap to listen. Tap again to replay."}</Text>
      </View>
      {ex.question ? <Text style={styles.label}>{ex.question}</Text> : null}
      <View style={{ gap: 10 }}>
        {ex.options.map((o, i) => {
          let mark: Mark = value === i ? "selected" : "idle";
          if (checked) mark = i === ex.answer ? "right" : value === i ? "wrong" : "idle";
          return <Tile key={`${i}-${o}`} label={o} mark={mark} wide disabled={checked} onPress={() => onChange(i)} />;
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Say it again
// ---------------------------------------------------------------------------
export type SayValue =
  | { stage: "idle" }
  | { stage: "recording" }
  | { stage: "checking" }
  | { stage: "scored"; result: SpeechCheck }
  /** The AI check isn't available: the student compares by ear and marks it themselves. */
  | { stage: "self"; uri: string | null; said?: boolean };

export const SAY_PASS = 70;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += chars[a >> 2] + chars[((a & 3) << 4) | ((b ?? 0) >> 4)] + (b === undefined ? "=" : chars[((b & 15) << 2) | ((c ?? 0) >> 6)]) + (c === undefined ? "=" : chars[c & 63]);
  }
  return out;
}

async function readBase64(uri: string): Promise<string> {
  let buf: ArrayBuffer;
  try {
    buf = await new File(uri).arrayBuffer();
  } catch {
    buf = await (await fetch(uri)).arrayBuffer();
  }
  return toBase64(buf);
}

export function SayView({ ex, value, onChange, checked }: { ex: SayExercise; value: SayValue; onChange: (v: SayValue) => void; checked: boolean }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const startedAt = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const pulse = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  useEffect(() => {
    pulse.value = value.stage === "recording" ? withRepeat(withSequence(withTiming(1.12, { duration: 500 }), withTiming(1, { duration: 500 })), -1) : withTiming(1);
  }, [value.stage, pulse]);

  useEffect(
    () => () => {
      recorder.stop().catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const start = async () => {
    setError(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError("Allow the microphone to practise speaking.");
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      onChange({ stage: "recording" });
    } catch (e) {
      console.warn("[drills] record failed", e);
      setError("Couldn't start the microphone. Try again.");
    }
  };

  const stop = async () => {
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
    } catch (e) {
      console.warn("[drills] stop failed", e);
    }
    await resetPlaybackRouting();
    if (!uri || Date.now() - startedAt.current < 700) {
      setError("That was too short. Tap the mic and say the whole sentence.");
      onChange({ stage: "idle" });
      return;
    }
    onChange({ stage: "checking" });
    try {
      const result = await checkSpeech({ sentence: ex.sentence, audio_base64: await readBase64(uri), mime_type: "audio/mp4" });
      onChange({ stage: "scored", result });
    } catch (e) {
      console.warn("[drills] speech check unavailable", e instanceof BackendError ? e.code : e);
      onChange({ stage: "self", uri });
    }
  };

  const recording = value.stage === "recording";
  const busy = value.stage === "checking";
  return (
    <View style={{ gap: 20, alignItems: "stretch" }}>
      <View style={[styles.questionCard, { flexDirection: "row", alignItems: "center", gap: 14 }]}>
        <HearButton text={ex.sentence} />
        <Text style={[styles.sentence, { flex: 1 }]}>{ex.sentence}</Text>
      </View>
      {ex.tip ? (
        <View style={styles.tipBox}>
          <Text style={styles.tipLabel}>HOW TO SAY IT</Text>
          <Text style={styles.tipText}>{ex.tip}</Text>
        </View>
      ) : null}

      {value.stage === "scored" ? <ScoreCard result={value.result} /> : null}
      {value.stage === "self" ? (
        <View style={styles.selfBox}>
          <Text style={styles.label}>Automatic checking isn't available right now.</Text>
          <Text style={styles.hint}>Play the model again and compare. Did you say every word clearly?</Text>
          {!checked ? (
            <View style={[styles.wrap, { justifyContent: "center" }]}>
              <Tile label="Not yet" mark={value.said === false ? "selected" : "idle"} onPress={() => onChange({ ...value, said: false })} />
              <Tile label="Yes, I said it" mark={value.said === true ? "selected" : "idle"} onPress={() => onChange({ ...value, said: true })} />
            </View>
          ) : null}
        </View>
      ) : null}

      {!checked && value.stage !== "self" ? (
        <View style={{ alignItems: "center", gap: 10 }}>
          <Animated.View style={pulseStyle}>
            <Tap
              onPress={() => void (recording ? stop() : start())}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={recording ? "Stop recording" : value.stage === "scored" ? "Try again" : "Start recording"}
              style={[styles.mic, recording && { backgroundColor: colors.error }]}
            >
              {busy ? <ActivityIndicator color={colors.white} /> : <MicIcon size={34} color={colors.white} />}
            </Tap>
          </Animated.View>
          <Text style={styles.hint}>{busy ? "Listening to you…" : recording ? "Tap to stop" : value.stage === "scored" ? "Tap to try again, or check your answer" : "Tap the mic and read the sentence"}</Text>
          {error ? <Text style={[styles.hint, { color: colors.error }]}>{error}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function ScoreCard({ result }: { result: SpeechCheck }) {
  const good = result.score >= SAY_PASS;
  return (
    <View style={[styles.scoreCard, markStyle(good ? "right" : "wrong")]}>
      <Text style={[styles.scoreNum, markText(good ? "right" : "wrong")]}>{result.score}%</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.label}>{good ? "Clear and complete" : "Some words were missing"}</Text>
        {result.missed.length ? <Text style={styles.hint}>Missed: {result.missed.join(", ")}</Text> : null}
        {result.tip ? <Text style={styles.hint}>{result.tip}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  questionCard: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 18 },
  question: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 24, color: colors.textBody },
  sentence: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 30, color: colors.ink },
  gap: { fontFamily: fonts.headingHeavy, textDecorationLine: "underline", color: colors.primaryDark },
  gapEmpty: { color: colors.placeholder },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  label: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 19, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: "center" },

  tileLip: { borderRadius: radius.md, backgroundColor: colors.track },
  ghostLip: { backgroundColor: colors.chip, paddingBottom: 0, marginTop: 3 },
  tile: { minHeight: 46, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, borderWidth: 2, borderColor: colors.track, backgroundColor: colors.surface, justifyContent: "center", alignItems: "center" },
  tileWide: { alignItems: "flex-start", paddingHorizontal: 16, paddingVertical: 14 },
  ghost: { backgroundColor: colors.chip, borderColor: colors.chip },
  tileText: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 22, color: colors.buttonInk },
  tileTextWide: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 23, color: colors.buttonInk },

  word: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10, borderWidth: 1.5, borderColor: "transparent" },
  wordText: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 26, color: colors.ink },

  answerLine: { minHeight: 120, flexDirection: "row", flexWrap: "wrap", gap: 8, alignContent: "flex-start", alignItems: "flex-start", padding: 12, borderRadius: radius.card, borderWidth: 2, borderColor: colors.track, borderStyle: "dashed", backgroundColor: colors.surface },

  hear: { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryTint },
  mic: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", borderBottomWidth: 4, borderBottomColor: colors.primaryShadow },
  selfBox: { gap: 10, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  scoreCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.card, borderWidth: 2 },
  scoreNum: { fontFamily: fonts.brand, fontSize: 30 },
  tipBox: { backgroundColor: colors.primaryTint, borderRadius: radius.md, padding: 14, gap: 4 },
  tipLabel: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.8, color: colors.primary },
  tipText: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
});
