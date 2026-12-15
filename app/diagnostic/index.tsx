import { useEffect, useRef } from "react";
import { type ScrollViewInstance } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { DiagnosticHeader } from "@/components/diagnostic/DiagnosticHeader";
import { DiagnosticShell } from "@/components/diagnostic/DiagnosticShell";
import { ListeningStage } from "@/components/diagnostic/ListeningStage";
import { ReadingStage } from "@/components/diagnostic/ReadingStage";
import { SpeakingStage, useSpeakingRecorder } from "@/components/diagnostic/SpeakingStage";
import { WritingStage } from "@/components/diagnostic/WritingStage";
import { countWords } from "@/lib/scoring";
import { planDiagnostic } from "@/lib/freshContent";
import { STAGES, useDiagnosticSets, useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useSeenHydrated } from "@/store/useSeenStore";

/** Hosts the four Quick Band Check stages under one header so progress feels continuous. */
export default function DiagnosticRoute() {
  const stage = useDiagnosticStore((s) => s.stage);
  const questionIndex = useDiagnosticStore((s) => s.questionIndex);
  const listeningAnswers = useDiagnosticStore((s) => s.listeningAnswers);
  const readingAnswers = useDiagnosticStore((s) => s.readingAnswers);
  const writingText = useDiagnosticStore((s) => s.writingText);
  const nextQuestion = useDiagnosticStore((s) => s.nextQuestion);
  const previousQuestion = useDiagnosticStore((s) => s.previousQuestion);
  const completeStage = useDiagnosticStore((s) => s.completeStage);
  const skipStage = useDiagnosticStore((s) => s.skipStage);
  const reset = useDiagnosticStore((s) => s.reset);
  const begin = useDiagnosticStore((s) => s.begin);
  const picks = useDiagnosticStore((s) => s.picks);
  const { listening: LISTENING, reading: READING, writing: WRITING, speaking: SPEAKING } = useDiagnosticSets();
  const historyReady = useSeenHydrated();
  const scroll = useRef<ScrollViewInstance>(null);
  const speaking = useSpeakingRecorder();

  // Coming back after a finished check starts a fresh attempt.
  useEffect(() => {
    if (useDiagnosticStore.getState().stage >= STAGES.length) reset();
  }, [reset]);

  // Fresh sets for this attempt: ones this phone / account hasn't done yet (src/lib/freshContent.ts).
  useEffect(() => {
    if (historyReady && !useDiagnosticStore.getState().picks) begin(planDiagnostic());
  }, [historyReady, picks, begin]);

  // Once every stage is done (or skipped), score it.
  useEffect(() => {
    if (stage >= STAGES.length) router.replace("/diagnostic/scoring");
  }, [stage]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [stage, questionIndex]);

  const key = STAGES[stage];

  let activeProgress = 0;
  let footer: React.ReactNode = null;
  let body: React.ReactNode = null;

  if (!picks) {
    // Choosing this attempt's sets (a moment while the history loads).
  } else if (key === "listening") {
    activeProgress = (questionIndex + 1) / LISTENING.questions.length;
    body = <ListeningStage key={LISTENING.id} />;
    const last = questionIndex === LISTENING.questions.length - 1;
    footer = (
      <Button
        label={last ? "Continue to Reading Mini Test" : "Next question"}
        onPress={nextQuestion}
        disabled={listeningAnswers[questionIndex] == null}
        testID="diag-next"
      />
    );
  } else if (key === "reading") {
    activeProgress = (questionIndex + 1) / READING.questions.length;
    body = <ReadingStage key={READING.id} />;
    const last = questionIndex === READING.questions.length - 1;
    footer = (
      <Button
        label={last ? "Continue to Writing Mini Test" : "Next question"}
        onPress={nextQuestion}
        disabled={readingAnswers[questionIndex] == null}
        testID="diag-next"
      />
    );
  } else if (key === "writing") {
    activeProgress = Math.max(0.12, Math.min(1, countWords(writingText) / WRITING.targetWords));
    body = <WritingStage onFocusInput={() => setTimeout(() => scroll.current?.scrollTo({ y: 60, animated: true }), 250)} />;
    footer = <Button label="Continue to Speaking Mini Test" onPress={completeStage} testID="diag-next" />;
  } else if (key === "speaking") {
    activeProgress = Math.max(0.12, speaking.elapsed / SPEAKING.maxSeconds);
    body = <SpeakingStage controls={speaking} />;
    footer = (
      <Button
        label="Finish & reveal my band"
        onPress={async () => {
          if (speaking.recording) await speaking.stop();
          completeStage();
        }}
        testID="diag-next"
      />
    );
  }

  const onBack = () => {
    if (speaking.recording) return;
    if (!previousQuestion()) {
      if (router.canGoBack()) router.back();
      else router.replace("/onboarding/daily-goal");
    }
  };

  const onSkip = async () => {
    if (speaking.recording) await speaking.stop();
    skipStage();
  };

  return (
    <DiagnosticShell
      ref={scroll}
      keyboardAware={key === "writing"}
      header={<DiagnosticHeader stage={Math.min(stage, 3)} activeProgress={activeProgress} onBack={onBack} onSkip={key ? onSkip : undefined} />}
      footer={footer}
    >
      {body}
    </DiagnosticShell>
  );
}
