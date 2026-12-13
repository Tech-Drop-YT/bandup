import type { Module } from "@/lib/dashboard";

/** Where a lesson was started from (saved on drill_sessions.source). */
export type DrillSource = "path" | "report" | "vault" | "progress";

type Base = {
  id: string;
  /** Short instruction shown above the exercise, e.g. "Pick the correct sentence". */
  prompt: string;
  /** Rule shown in the feedback sheet after answering. */
  explanation?: string;
  /** mistake_vault row this exercise came from (its SM-2 date moves when the lesson ends). */
  vaultId?: string;
  /** "mine" = built from the student's own mistake; "fresh" = a new sentence on the same rule. */
  origin: "mine" | "fresh";
};

/** Pick one option. Used for "Pick the correct sentence" and "Answer again" (Reading/Listening). */
export type ChooseExercise = Base & { kind: "choose"; question?: string; options: string[]; answer: number };
/** Sentence with one gap; pick the word(s) that fill it. */
export type GapExercise = Base & { kind: "gap"; before: string; after: string; options: string[]; answer: number };
/** Tap the wrong word in a sentence, then pick its fix. */
export type TapFixExercise = Base & { kind: "tap_fix"; tokens: string[]; wrongIndex: number; options: string[]; answer: number };
/** Build the correct sentence from word tiles (plus a distractor or two). */
export type BuildExercise = Base & { kind: "build"; answer: string[]; extra: string[] };
/** Hear the model sentence, say it, get a match score. */
export type SayExercise = Base & { kind: "say"; sentence: string };

export type Exercise = ChooseExercise | GapExercise | TapFixExercise | BuildExercise | SayExercise;

export type Lesson = {
  module: Module;
  skillTag: string | null;
  title: string;
  /** One line rule the lesson practises (shown on the intro card). */
  rule: string;
  exercises: Exercise[];
  /** True when fresh sentences came from the AI; false when built on the phone only. */
  ai: boolean;
};

/** A Mistake Vault card, as read from public.mistake_vault. */
export type VaultCard = {
  id: string;
  module: string;
  item_type: string;
  original_text: string;
  corrected_text: string;
  explanation: string | null;
  skill_tag: string | null;
};
