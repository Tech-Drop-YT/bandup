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
/** Hear the model sentence, say it, get a match score. `tip` is a pronunciation hint shown under it. */
export type SayExercise = Base & { kind: "say"; sentence: string; tip?: string };
/** Tap matching pairs (synonyms, collocations, word and meaning). */
export type MatchExercise = Base & { kind: "match"; pairs: [string, string][] };
/** Hear a word or sentence, pick what you heard (minimal pairs, numbers, spelling). */
export type ListenExercise = Base & { kind: "listen"; audio: string; question?: string; options: string[]; answer: number };

export type Exercise = ChooseExercise | GapExercise | TapFixExercise | BuildExercise | SayExercise | MatchExercise | ListenExercise;

/** What kind of skill a coach lesson trains. */
export type CoachCategory = "grammar" | "wording" | "vocabulary" | "pronunciation" | "fluency" | "reading" | "listening" | "ideas";

/** One practice item, as the coach AI or the built-in concept library writes it. The app turns it into an Exercise. */
export type CoachItem =
  | { type: "fix"; wrong: string; right: string; why: string }
  | { type: "choose"; prompt?: string; question?: string; options: string[]; answer: string; why: string }
  | { type: "match"; prompt?: string; pairs: [string, string][]; why?: string }
  | { type: "say"; text: string; tip: string }
  | { type: "listen"; text: string; question?: string; options: string[]; answer: string; why: string };

/** A short lesson card: what the rule is, two examples, a memory trick. */
export type CoachTeach = {
  explain: string;
  examples: { wrong: string; right: string }[];
  tip: string;
  /** The common trap, shown in a yellow note. */
  trap?: string;
};

/** The teaching part of a coach lesson. `reteach` explains the same rule another way after a failed round. */
export type CoachPlan = {
  concept: string;
  category: CoachCategory;
  teach: CoachTeach;
  reteach: CoachTeach;
  /** The student's own slip, shown next to the fix on the lesson card. */
  yourMistake?: { wrong: string; right: string; why?: string };
};

export type Lesson = {
  module: Module;
  skillTag: string | null;
  title: string;
  /** One line rule the lesson practises (shown on the intro card). */
  rule: string;
  exercises: Exercise[];
  /** True when fresh sentences came from the AI; false when built on the phone only. */
  ai: boolean;
  /** Teach, mini test, new scenario until mastered. */
  coach: CoachPlan;
  /** Fresh practice items not used yet, drawn for each new-scenario round. */
  pool: Exercise[];
  /** Built-in concept id, so more local items can be drawn when the pool runs dry. */
  conceptId: string;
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
