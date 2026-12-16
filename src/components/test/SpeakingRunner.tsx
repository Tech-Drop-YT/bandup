import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import Svg, { Rect } from "react-native-svg";
import { Button } from "@/components/Button";
import { ExamTextInput } from "@/components/ExamTextInput";
import { Tap } from "@/components/Tap";
import * as Speech from "expo-speech";
import { ExaminerPrompt } from "@/components/cast/ExaminerPrompt";
import { MicIcon } from "@/components/diagnostic/bandCheckIcons";
import { part3ForTopic, type FullTest } from "@/content/practiceTests";
import { ProgressCard } from "./ProgressCard";
import { getPart3Questions, withTimeout, type SpeakingAnswer } from "@/lib/backend";
import { uploadRecording } from "@/lib/attempts";
import { PAYWALL_ENABLED } from "@/config/flags";
import { resetPlaybackRouting } from "@/lib/audioMode";
import { colors, fonts } from "@/theme/tokens";
import { TestShell, confirmLeave, fmtClock, useCountdown } from "./TestShell";

const LIMIT = { 1: 45, 2: 120, 3: 60 } as const;
const PREP_SECONDS = 60;

type Clip = { part: 1 | 2 | 3; question: string; uri: string | null; duration: number; path: Promise<string | null> };
type Step = { stage: "intro" } | { stage: "q"; part: 1 | 3; i: number } | { stage: "prep" } | { stage: "talk" } | { stage: "loading3" } | { stage: "finishing" };

/** One shared expo-audio recorder: start, stop, live elapsed and an auto-stop at `max` seconds. */
function useClipRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);
  const usingMic = useRef(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(async (): Promise<{ uri: string | null; duration: number }> => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    const duration = Math.round(((Date.now() - startedAt.current) / 1000) * 10) / 10;
    let uri: string | null = null;
    if (usingMic.current) {
      try {
        await recorder.stop();
        uri = recorder.uri;
      } catch {
        uri = null;
      }
    }
    usingMic.current = false;
    setRecording(false);
    return { uri, duration };
  }, [recorder]);

  const start = useCallback(async () => {
    setError(null);
    usingMic.current = false;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (perm.granted) {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        usingMic.current = true;
      } else {
        setError("Microphone access is off. Turn it on in Settings so your answers can be scored.");
      }
    } catch {
      setError("Couldn't start the microphone on this device.");
    }
    startedAt.current = Date.now();
    setElapsed(0);
    setRecording(true);
    tick.current = setInterval(() => setElapsed((Date.now() - startedAt.current) / 1000), 200);
  }, [recorder]);

  useEffect(
    () => () => {
      if (tick.current) clearInterval(tick.current);
      if (usingMic.current) recorder.stop().catch(() => {});
    },
    [recorder],
  );

  return { recording, elapsed, error, start, stop };
}

type Props = {
  test: FullTest;
  mode?: "practice" | "mock";
  credits: number;
  onSubmit: (answers: SpeakingAnswer[], timeSpent: number) => void;
  onExit: () => void;
};

/** IELTS Speaking: Part 1 interview, Part 2 cue card (1 min prep + notes, 2 min talk), Part 3 discussion. */
export function SpeakingRunner({ test, mode = "practice", credits, onSubmit, onExit }: Props) {
  const script = test.speaking!;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const rec = useClipRecorder();
  const [step, setStep] = useState<Step>({ stage: "intro" });
  const [notes, setNotes] = useState("");
  const [part3, setPart3] = useState<string[]>(script.part3);
  const [hasAnswer, setHasAnswer] = useState(false);
  const [loadStep, setLoadStep] = useState(0);
  const clips = useRef<Clip[]>([]);
  const session = useRef(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`);
  const startedAt = useRef(0);

  const part: 1 | 2 | 3 = step.stage === "q" ? step.part : step.stage === "prep" || step.stage === "talk" ? 2 : step.stage === "loading3" || step.stage === "finishing" ? 3 : 1;
  const question = step.stage === "q" ? (step.part === 1 ? script.part1[step.i] : part3[step.i]) : script.cueCard.topic;
  const limit = LIMIT[part];

  const saveClip = useCallback((p: 1 | 2 | 3, q: string, uri: string | null, duration: number) => {
    const name = `part${p}-${clips.current.filter((c) => c.part === p).length + 1}`;
    const path = uri ? uploadRecording(uri, session.current, name).catch(() => null) : Promise.resolve(null);
    const clip = { part: p, question: q, uri, duration, path };
    clips.current.push(clip);
    return clip;
  }, []);

  const finish = useCallback(async () => {
    setStep({ stage: "finishing" });
    setLoadStep(0);
    void resetPlaybackRouting();
    // Every upload has its own timeout; this caps the whole wait as well.
    const paths = await withTimeout(Promise.all(clips.current.map((c) => c.path)), 45_000, "Uploading your answers").catch((e) => {
      console.warn("[speaking] uploads did not finish", e instanceof Error ? e.message : e);
      return clips.current.map(() => null);
    });
    const answers: SpeakingAnswer[] = clips.current.map((c, i) => ({
      part: c.part,
      question: c.question,
      audio_path: paths[i] ?? undefined,
      duration_seconds: c.duration,
      mime_type: "audio/mp4",
    }));
    onSubmit(answers, (Date.now() - startedAt.current) / 1000);
  }, [onSubmit]);

  /** Stops the current answer (if recording) and moves to the next question or part. */
  const busy = useRef(false);
  const next = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await advance();
    } finally {
      busy.current = false;
    }
    async function advance() {
      if (rec.recording) {
        const { uri, duration } = await rec.stop();
        const clip = saveClip(part, question, uri, duration);
        if (step.stage === "talk") {
          // Part 3 follow-ups built from what the student just said. Any failure or timeout falls
          // back to topic-matched questions, so the test can always be finished.
          setStep({ stage: "loading3" });
          setLoadStep(0);
          const fallback = script.part3.length ? script.part3 : part3ForTopic(script.cueCard.topic);
          try {
            const path = await withTimeout(clip.path, 25_000, "Uploading your Part 2 answer");
            if (!path) throw new Error("Part 2 recording was not uploaded");
            setLoadStep(1);
            const ticker = setTimeout(() => setLoadStep(2), 5000);
            const res = await getPart3Questions(`${script.cueCard.topic}\n${script.cueCard.points.join("\n")}`, {
              part: 2,
              question,
              audio_path: path,
              duration_seconds: duration,
            }).finally(() => clearTimeout(ticker));
            setPart3(res.questions.length ? res.questions.slice(0, 4) : fallback.slice(0, 3));
          } catch (e) {
            console.warn("[speaking] Part 3 questions fell back to the topic set", e);
            setPart3(fallback.slice(0, 3));
          }
          setHasAnswer(false);
          setStep({ stage: "q", part: 3, i: 0 });
          return;
        }
      }
      setHasAnswer(false);
      if (step.stage === "q" && step.part === 1) {
        if (step.i + 1 < script.part1.length) setStep({ stage: "q", part: 1, i: step.i + 1 });
        else setStep({ stage: "prep" });
      } else if (step.stage === "q" && step.part === 3) {
        if (step.i + 1 < part3.length) setStep({ stage: "q", part: 3, i: step.i + 1 });
        else void finish();
      }
    }
  }, [rec, saveClip, part, question, step, script, part3.length, finish]);

  // Auto-stop at the part's limit.
  useEffect(() => {
    if (rec.recording && rec.elapsed >= limit) void next();
  }, [rec.recording, rec.elapsed, limit, next]);

  const startTalk = useCallback(async () => {
    setStep({ stage: "talk" });
    await Speech.stop();
    await rec.start();
    setHasAnswer(true);
  }, [rec]);

  // Part 2 preparation: 1 minute, then the talk starts automatically.
  const prep = useCountdown(PREP_SECONDS, () => void startTalk(), step.stage === "prep");

  const toggle = async () => {
    if (rec.recording) {
      await next();
    } else {
      // Kilo stops talking before the mic opens, so the question never ends up in the answer.
      await Speech.stop();
      await rec.start();
      setHasAnswer(true);
    }
  };

  const timeLeft = step.stage === "prep" ? prep.left : rec.recording ? Math.max(0, limit - rec.elapsed) : null;
  const totalQs = script.part1.length + 1 + part3.length;
  const doneQs =
    step.stage === "q"
      ? step.part === 1
        ? step.i
        : script.part1.length + 1 + step.i
      : step.stage === "intro"
        ? 0
        : step.stage === "prep" || step.stage === "talk"
          ? script.part1.length
          : totalQs;

  if (step.stage === "intro") {
    return (
      <TestShell
        title={mode === "mock" ? "Mock Exam · Speaking" : test.title}
        subtitle="Speaking · 3 parts · about 12 minutes"
        onBack={onExit}
        close={mode === "mock"}
        footer={
          <Button
            label="Start Part 1"
            // While the paywall is paused the test can still be taken; the server decides on credits.
            disabled={PAYWALL_ENABLED && credits <= 0}
            onPress={() => {
              startedAt.current = Date.now();
              setStep({ stage: "q", part: 1, i: 0 });
            }}
          />
        }
      >
        <ExaminerPrompt prompt="Hi, I'm Kilo, your examiner today. I'll ask the questions out loud. Answer just like the real test." />
        {[
          { n: "Part 1", t: "Introduction & interview", d: `${script.part1.length} short questions about you. Up to ${LIMIT[1]} s each.` },
          { n: "Part 2", t: "Cue card", d: "1 minute to prepare with a notes pad, then talk for up to 2 minutes." },
          { n: "Part 3", t: "Discussion", d: "Follow-up questions built from your Part 2 answer. Up to 1 min each." },
        ].map((p) => (
          <View key={p.n} style={styles.partCard}>
            <View style={styles.partBadge}>
              <Text style={styles.partBadgeText}>{p.n}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.partTitle}>{p.t}</Text>
              <Text style={styles.small}>{p.d}</Text>
            </View>
          </View>
        ))}
        <View style={[styles.note, credits <= 0 && { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" }]}>
          <Text style={[styles.small, { color: credits <= 0 ? colors.error : colors.textBody }]}>
            {credits <= 0
              ? "You have no Speaking credits left. A full Speaking test uses 1 credit, so scoring will fail until credits are added."
              : `This full test uses 1 of your ${credits} Speaking credits. If we can't hear any speech, the credit is given back.`}
          </Text>
        </View>
      </TestShell>
    );
  }

  if (step.stage === "loading3") {
    return <ProgressCard title="Preparing your Part 3 questions" steps={["Uploading audio…", "Analyzing fluency…", "Writing Part 3 questions…"]} current={loadStep} />;
  }
  if (step.stage === "finishing") {
    return <ProgressCard title="Saving your answers" steps={["Uploading audio…", "Sending to your AI examiner…"]} current={0} />;
  }

  const isPrep = step.stage === "prep";
  const isTalk = step.stage === "talk";
  const partLabel = part === 1 ? "Part 1 · Interview" : part === 2 ? "Part 2 · Cue card" : "Part 3 · Discussion";
  const lastQ = step.stage === "q" && step.part === 3 && step.i + 1 >= part3.length;

  return (
    <TestShell
      ref={scrollRef}
      title={mode === "mock" ? "Mock Exam · Speaking" : partLabel}
      // The test title is often the cue card ("Part 2 Cue Card: …"), which reads wrong on Part 1 and 3.
      subtitle={mode === "mock" ? partLabel : part === 2 ? script.cueCard.topic : "Speaking test"}
      fill={!isPrep}
      onBack={() => confirmLeave(onExit, "Your recordings will be lost and no credit is used.")}
      close={mode === "mock"}
      timeLeft={timeLeft}
      progress={doneQs / totalQs}
      footer={
        isPrep ? (
          <Button label="I'm ready, start speaking" onPress={() => void startTalk()} />
        ) : (
          <Button
            label={
              rec.recording
                ? isTalk
                  ? "Finish Part 2"
                  : lastQ
                    ? "Finish & get my report"
                    : "Next question"
                : hasAnswer
                  ? lastQ
                    ? "Finish & get my report"
                    : "Next question"
                  : "Skip question"
            }
            variant={rec.recording || hasAnswer ? "primary" : "secondary"}
            onPress={() => void next()}
          />
        )
      }
    >
      {step.stage === "q" ? (
        <>
          <Text style={styles.kicker}>
            {partLabel.toUpperCase()} · QUESTION {step.i + 1} OF {step.part === 1 ? script.part1.length : part3.length}
          </Text>
          <ExaminerPrompt key={`${step.part}-${step.i}`} prompt={question} speak={!rec.recording} listening={rec.recording} />
        </>
      ) : (
        <View style={{ gap: 14 }}>
        <ExaminerPrompt
          prompt={isPrep ? "Here's your topic. Take one minute to make notes, then talk for up to two minutes." : "Off you go. Keep talking until I stop you."}
          key={isPrep ? "prep" : "talk"}
          speak={isPrep}
          listening={rec.recording}
        />
        <View style={styles.cue}>
          <Text style={styles.kicker}>PART 2 · CUE CARD</Text>
          <Text style={styles.cueTopic}>{script.cueCard.topic}</Text>
          <Text style={styles.small}>You should say:</Text>
          {script.cueCard.points.map((p) => (
            <View key={p} style={styles.bulletRow}>
              <View style={styles.bullet} />
              <Text style={styles.bulletText}>{p}</Text>
            </View>
          ))}
        </View>
        </View>
      )}

      {isPrep ? (
        <View style={styles.notes}>
          <Text style={styles.partTitle}>Your notes ({fmtClock(prep.left)} to prepare)</Text>
          <ExamTextInput
            multiline
            value={notes}
            onChangeText={setNotes}
            placeholder="Jot down key words to guide your talk…"
            accessibilityLabel="Preparation notes"
            onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350)}
            style={styles.notesInput}
          />
        </View>
      ) : (
        <View style={styles.answerArea}>
          {isTalk && notes.trim() ? (
            <View style={styles.notesRead}>
              <Text style={styles.kicker}>YOUR NOTES</Text>
              <Text style={styles.bulletText}>{notes}</Text>
            </View>
          ) : null}
          <MicButton recording={rec.recording} onPress={() => void toggle()} disabled={isTalk && !rec.recording} />
          <Text style={styles.micLabel}>{rec.recording ? "Recording… tap to stop" : hasAnswer ? "Answer saved" : "Tap the mic and answer out loud"}</Text>
          <Text style={styles.timer}>
            {fmtClock(rec.recording ? rec.elapsed : 0)} / {fmtClock(limit)}
          </Text>
          {rec.error ? <Text style={styles.error}>{rec.error}</Text> : null}
        </View>
      )}
    </TestShell>
  );
}

function MicButton({ recording, onPress, disabled }: { recording: boolean; onPress: () => void; disabled?: boolean }) {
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
    <View style={styles.micWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }] },
        ]}
      />
      <View style={styles.halo} />
      <Tap
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={recording ? "Stop recording" : "Start recording"}
        style={({ pressed }) => [styles.mic, { backgroundColor: recording ? colors.live : colors.inkDeep, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
      >
        {recording ? (
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Rect x="5" y="5" width="14" height="14" rx="3" fill="#FFFFFF" />
          </Svg>
        ) : (
          <MicIcon />
        )}
      </Tap>
    </View>
  );
}

const MIC = 92;
const styles = StyleSheet.create({
  kicker: { fontFamily: fonts.heading, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, color: "#6D28D9" },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  partCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: colors.chip },
  partBadge: { borderRadius: 12, backgroundColor: "#EDE9FE", paddingVertical: 8, paddingHorizontal: 10 },
  partBadgeText: { fontFamily: fonts.heading, fontSize: 13, color: "#6D28D9" },
  partTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 20, color: colors.ink },
  note: { borderRadius: 16, borderWidth: 1, borderColor: colors.track, backgroundColor: colors.surface, padding: 12 },
  wait: { alignItems: "center", gap: 12, paddingTop: 80, paddingHorizontal: 20 },
  cue: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.track },
  cueTopic: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, color: colors.ink },
  bulletRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  bullet: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  bulletText: { flex: 1, fontFamily: fonts.heading, fontSize: 14, lineHeight: 20, color: colors.textBody },
  notes: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.chip },
  notesInput: { minHeight: 160, padding: 0, fontSize: 15, lineHeight: 22 },
  notesRead: { backgroundColor: "#FEF9C3", borderRadius: 16, padding: 12, gap: 4 },
  // Fills the space between the question and the footer button and centers the mic in it.
  answerArea: { flex: 1, justifyContent: "center", gap: 12, paddingVertical: 16 },
  micWrap: { alignSelf: "center", width: MIC + 40, height: MIC + 40, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: MIC + 40, height: MIC + 40, borderRadius: (MIC + 40) / 2, backgroundColor: colors.primary },
  halo: { position: "absolute", width: MIC + 40, height: MIC + 40, borderRadius: (MIC + 40) / 2, backgroundColor: colors.primaryTint },
  mic: { width: MIC, height: MIC, borderRadius: MIC / 2, alignItems: "center", justifyContent: "center", elevation: 8 },
  micLabel: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, color: colors.ink, textAlign: "center" },
  timer: { fontFamily: fonts.brand, fontSize: 16, color: colors.textSubtle, textAlign: "center" },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.error, textAlign: "center" },
});
