import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { diagnosticSets, type DiagnosticPicks, type TfngAnswer } from "@/content/diagnostic";
import { finishDiagnosticStage } from "@/lib/freshContent";
import { scoreDiagnostic, type SkillScores } from "@/lib/scoring";

export const STAGES = ["listening", "reading", "writing", "speaking"] as const;
export type Stage = (typeof STAGES)[number];

type DiagnosticState = {
  /** The four sets of this attempt (null until the check opens and picks fresh ones). */
  picks: DiagnosticPicks | null;
  /** Index into STAGES. */
  stage: number;
  /** Question index within the Listening / Reading stage. */
  questionIndex: number;
  listeningStarted: boolean;
  listeningFinished: boolean;
  listeningAnswers: (number | null)[];
  readingAnswers: (TfngAnswer | null)[];
  writingText: string;
  speakingAudioUri: string | null;
  speakingDurationSec: number;
  skipped: Record<Stage, boolean>;
  scores: SkillScores | null;
  /** The account this result was saved to. null = taken on this phone and not saved yet. */
  ownerId: string | null;

  /** Starts an attempt with these sets (from planDiagnostic()). */
  begin: (picks: DiagnosticPicks) => void;
  /** Marks the result as saved to this account. */
  setOwner: (userId: string) => void;
  /** Puts the account's saved result on this phone (after a reload or on a new phone). */
  hydrate: (scores: SkillScores, userId: string) => void;
  startListening: () => void;
  finishListening: () => void;
  answerListening: (question: number, option: number) => void;
  answerReading: (question: number, answer: TfngAnswer) => void;
  setWritingText: (text: string) => void;
  setSpeakingRecording: (uri: string | null, durationSec: number) => void;
  nextQuestion: () => void;
  previousQuestion: () => boolean;
  completeStage: () => void;
  skipStage: () => void;
  computeScores: () => SkillScores;
  reset: () => void;
};

const initial = () => ({
  picks: null as DiagnosticPicks | null,
  stage: 0,
  questionIndex: 0,
  listeningStarted: false,
  listeningFinished: false,
  listeningAnswers: [] as (number | null)[],
  readingAnswers: [] as (TfngAnswer | null)[],
  writingText: "",
  speakingAudioUri: null as string | null,
  speakingDurationSec: 0,
  skipped: { listening: false, reading: false, writing: false, speaking: false },
  scores: null as SkillScores | null,
  ownerId: null as string | null,
});

function questionCount(stage: number, picks: DiagnosticPicks | null): number {
  const sets = diagnosticSets(picks);
  if (STAGES[stage] === "listening") return sets.listening.questions.length;
  if (STAGES[stage] === "reading") return sets.reading.questions.length;
  return 1;
}

/** The set shown in a stage counts as seen once the student finishes that stage. */
function stageDone(stage: number, picks: DiagnosticPicks | null) {
  const key = STAGES[stage];
  if (key && picks) finishDiagnosticStage(key, picks[key]);
}

export const useDiagnosticStore = create<DiagnosticState>()(persist((set, get) => ({
  ...initial(),

  begin: (picks) => {
    const sets = diagnosticSets(picks);
    set({
      ...initial(),
      scores: get().scores,
      ownerId: get().ownerId,
      picks,
      listeningAnswers: sets.listening.questions.map(() => null),
      readingAnswers: sets.reading.questions.map(() => null),
    });
  },
  setOwner: (ownerId) => set({ ownerId }),
  hydrate: (scores, ownerId) => set({ scores, ownerId }),

  startListening: () => set({ listeningStarted: true }),
  finishListening: () => set({ listeningFinished: true }),
  answerListening: (question, option) =>
    set((s) => {
      if (!s.listeningStarted) return s; // answers unlock on play
      const listeningAnswers = [...s.listeningAnswers];
      listeningAnswers[question] = option;
      return { listeningAnswers };
    }),
  answerReading: (question, answer) =>
    set((s) => {
      const readingAnswers = [...s.readingAnswers];
      readingAnswers[question] = answer;
      return { readingAnswers };
    }),
  setWritingText: (writingText) => set({ writingText }),
  setSpeakingRecording: (speakingAudioUri, speakingDurationSec) => set({ speakingAudioUri, speakingDurationSec }),

  nextQuestion: () => {
    const { stage, questionIndex, picks } = get();
    if (questionIndex < questionCount(stage, picks) - 1) set({ questionIndex: questionIndex + 1 });
    else get().completeStage();
  },
  /** Returns false when already at the first question of the first stage. */
  previousQuestion: () => {
    const { stage, questionIndex, picks } = get();
    if (questionIndex > 0) {
      set({ questionIndex: questionIndex - 1 });
      return true;
    }
    if (stage > 0) {
      const prev = stage - 1;
      set({ stage: prev, questionIndex: questionCount(prev, picks) - 1 });
      return true;
    }
    return false;
  },
  completeStage: () => {
    const { stage, picks } = get();
    stageDone(stage, picks);
    set({ stage: Math.min(STAGES.length, stage + 1), questionIndex: 0 });
  },
  skipStage: () =>
    set((s) => {
      const key = STAGES[s.stage];
      if (!key) return s;
      // A skipped set isn't offered again next time either.
      stageDone(s.stage, s.picks);
      return { skipped: { ...s.skipped, [key]: true }, stage: s.stage + 1, questionIndex: 0 };
    }),

  computeScores: () => {
    const s = get();
    const scores = scoreDiagnostic(diagnosticSets(s.picks), {
      listeningAnswers: s.listeningAnswers,
      readingAnswers: s.readingAnswers,
      writingText: s.writingText,
      speakingAudioUri: s.speakingAudioUri,
      speakingDurationSec: s.speakingDurationSec,
      skipped: s.skipped,
      allowSimulatedSpeaking: __DEV__,
    });
    // A new result: not saved to any account yet.
    set({ scores, ownerId: null });
    return scores;
  },
  reset: () => set(initial()),
}), {
  name: "bandup-diagnostic",
  storage: createJSONStorage(() => AsyncStorage),
  // Only the result survives a reload; a half-finished check starts again.
  partialize: (s) => ({ scores: s.scores, ownerId: s.ownerId }),
}));

/** The four sets of the current attempt. */
export function useDiagnosticSets() {
  const picks = useDiagnosticStore((s) => s.picks);
  return useMemo(() => diagnosticSets(picks), [picks]);
}
