/**
 * Local mock evaluator for the Quick Band Check. Deliberately strict so the
 * diagnostic cannot be gamed. Swap `scoreDiagnostic` for a Supabase Edge
 * Function call in Step 4; the output shape stays the same. The answer keys come in as the
 * attempt's sets (first argument), since each attempt draws different sets from the pools.
 */
import type { ListeningSet, ReadingSet, SpeakingSet, TfngAnswer } from "@/content/diagnostic";

export type SkillScores = {
  listening: number;
  reading: number;
  writing: number;
  speaking: number;
  overall: number;
};

export type DiagnosticInput = {
  listeningAnswers: (number | null)[];
  readingAnswers: (TfngAnswer | null)[];
  writingText: string;
  speakingAudioUri: string | null;
  speakingDurationSec: number;
  skipped: { listening: boolean; reading: boolean; writing: boolean; speaking: boolean };
  /** Dev builds only: score a timed attempt even when no audio file was captured. */
  allowSimulatedSpeaking?: boolean;
};

/** Nearest half band, clamped to 0-9. */
export function toHalfBand(value: number): number {
  return Math.min(9, Math.max(0, Math.round(value * 2) / 2));
}

/**
 * Official IELTS overall rounding: average the four skills, then
 * .25 rounds up to .5 and .75 rounds up to the next whole band.
 */
export function overallBand(scores: number[]): number {
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const whole = Math.floor(avg);
  const frac = avg - whole;
  if (frac < 0.25) return whole;
  if (frac < 0.75) return whole + 0.5;
  return whole + 1;
}

/** Correct answers out of N mapped onto 0-9 (0 correct is always 0.0). */
export function bandFromCorrect(correct: number, total: number): number {
  if (correct <= 0 || total <= 0) return 0;
  return toHalfBand((correct / total) * 9);
}

export function scoreListening(set: ListeningSet, answers: (number | null)[]): number {
  const correct = set.questions.filter((q, i) => answers[i] === q.answer).length;
  return bandFromCorrect(correct, set.questions.length);
}

export function scoreReading(set: ReadingSet, answers: (TfngAnswer | null)[]): number {
  const correct = set.questions.filter((q, i) => answers[i] === q.answer).length;
  return bandFromCorrect(correct, set.questions.length);
}

export function countWords(text: string): number {
  return tokenize(text).length;
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-zÀ-ɏ']+/g) ?? []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);
}

const VOWELS = /[aeiouy]/;

/** True when the text looks like keyboard mashing or copy-paste repetition. */
export function looksLikeGibberish(text: string): boolean {
  const words = tokenize(text);
  if (words.length === 0) return true;
  const unique = new Set(words);
  const uniqueRatio = unique.size / words.length;
  const noVowel = words.filter((w) => w.length > 2 && !VOWELS.test(w)).length / words.length;
  const avgLen = words.reduce((a, w) => a + w.length, 0) / words.length;
  const longRuns = /(.)\1{3,}/.test(text.toLowerCase());
  const repeatedPhrase = /(\b\w+\b(?:\s+\b\w+\b){1,4})(?:\s+\1){2,}/i.test(text);
  return uniqueRatio < 0.4 || noVowel > 0.25 || avgLen > 11 || avgLen < 2.5 || longRuns || repeatedPhrase;
}

const LINKERS = ["however", "because", "therefore", "although", "moreover", "furthermore", "for example", "for instance", "in addition", "on the other hand", "while", "whereas", "as a result", "in conclusion", "firstly", "secondly"];

export function scoreWriting(text: string): number {
  const words = tokenize(text);
  const unique = new Set(words);
  if (unique.size < 15 || looksLikeGibberish(text)) return 0;

  const lower = text.toLowerCase();
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);
  const lengthScore = Math.min(1, words.length / 100) * 2.5; // up to 2.5 for reaching 100 words
  const diversity = Math.min(1, unique.size / words.length / 0.7) * 1.5; // up to 1.5
  const linkers = Math.min(3, LINKERS.filter((l) => lower.includes(l)).length) * 0.4; // up to 1.2
  const structure = Math.min(1, sentences.length / 5) * 0.8; // up to 0.8
  // A mock can only place a student up to 7.5; the AI examiner handles the top bands.
  return toHalfBand(Math.min(7.5, 2 + lengthScore + diversity + linkers + structure));
}

export function scoreSpeaking(set: SpeakingSet, uri: string | null, durationSec: number, skipped: boolean, allowSimulated = false): number {
  if (skipped || durationSec < set.minSeconds) return 0;
  if (!uri && !allowSimulated) return 0;
  // Placeholder until the recording is transcribed and scored by the AI examiner:
  // sustained speech earns more, capped at 6.5 for a local estimate.
  const sustained = Math.min(1, durationSec / 45);
  const base = uri ? 3.5 : 3;
  return toHalfBand(Math.min(6.5, base + sustained * 3));
}

export function scoreDiagnostic(sets: { listening: ListeningSet; reading: ReadingSet; speaking: SpeakingSet }, input: DiagnosticInput): SkillScores {
  const listening = input.skipped.listening ? 0 : scoreListening(sets.listening, input.listeningAnswers);
  const reading = input.skipped.reading ? 0 : scoreReading(sets.reading, input.readingAnswers);
  const writing = input.skipped.writing ? 0 : scoreWriting(input.writingText);
  const speaking = scoreSpeaking(sets.speaking, input.speakingAudioUri, input.speakingDurationSec, input.skipped.speaking, input.allowSimulatedSpeaking);
  return { listening, reading, writing, speaking, overall: overallBand([listening, reading, writing, speaking]) };
}
