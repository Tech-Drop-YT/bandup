/**
 * Builds Fix-it drill exercises on the phone from Mistake Vault cards (original -> corrected).
 * No network needed: this is the fallback when the AI can't add fresh sentences, and the
 * source of the "mine" exercises in every lesson.
 */
import { isUsableCard } from "./vaultRow";
import type { BuildExercise, ChooseExercise, Exercise, GapExercise, SayExercise, TapFixExercise, VaultCard } from "./types";

/** Words students often swap; used to make believable wrong options. */
const CONFUSIONS: string[][] = [
  // Only swaps that are clearly wrong in the same slot, so a distractor is never also correct.
  ["is", "are", "being"],
  ["was", "were"],
  ["has", "have", "having"],
  ["does", "do", "doing"],
  ["in", "on", "at", "for", "with"],
  ["much", "many"],
  ["less", "fewer"],
  ["their", "there", "they're"],
  ["its", "it's"],
  ["affect", "effect"],
  ["this", "these"],
  ["that", "those"],
]

export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function norm(word: string): string {
  return word
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

export function normSentence(s: string): string {
  return s
    .split(/\s+/)
    .map(norm)
    .filter(Boolean)
    .join(" ");
}

function words(s: string): string[] {
  return s.trim().split(/\s+/).filter(Boolean);
}

/** Options list with the right answer at a random index; duplicates and empties removed. */
function withAnswer(answer: string, wrong: string[], max = 3): { options: string[]; answer: number } {
  const seen = new Set([normSentence(answer)]);
  const picks: string[] = [];
  for (const w of wrong) {
    const k = normSentence(w);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    picks.push(w);
    if (picks.length >= max - 1) break;
  }
  const options = shuffle([answer, ...picks]);
  return { options, answer: options.indexOf(answer) };
}

/** Other words from the same confusion set as `word` (keeps the word's capitalisation). */
function confusablesFor(word: string, wrongWord?: string): string[] {
  const k = norm(word);
  const set = CONFUSIONS.find((s) => s.includes(k));
  let out = set ? set.filter((w) => w !== k) : [];
  if (!set && wrongWord && /^[a-z]+$/.test(k) && (norm(wrongWord) === `${k}s` || `${norm(wrongWord)}s` === k)) {
    // An agreement slip (live/lives): add the -ing form as a third believable option.
    const stem = k.endsWith("s") ? k.slice(0, -1) : k;
    out = [stem.endsWith("e") ? `${stem.slice(0, -1)}ing` : `${stem}ing`];
  }
  const cap = /^[A-Z]/.test(word);
  return shuffle(out).map((w) => (cap ? w[0].toUpperCase() + w.slice(1) : w));
}

/** One changed span: orig[o0..o1) became corr[c0..c1). */
type Hunk = { o0: number; o1: number; c0: number; c1: number };
type Diff = { orig: string[]; corr: string[]; hunks: Hunk[] };

/** Word-level diff (longest common subsequence), so two separate fixes stay two hunks. */
function diff(original: string, corrected: string): Diff | null {
  const orig = words(original);
  const corr = words(corrected);
  if (!orig.length || !corr.length || orig.length > 60 || corr.length > 60) return null;
  const a = orig.map(norm);
  const b = corr.map(norm);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hunks: Hunk[] = [];
  let i = 0;
  let j = 0;
  let open: Hunk | null = null;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      if (open) hunks.push(open);
      open = null;
      i++;
      j++;
      continue;
    }
    if (!open) open = { o0: i, o1: i, c0: j, c1: j };
    if (j < b.length && (i >= a.length || dp[i][j + 1] >= dp[i + 1][j])) open.c1 = ++j;
    else open.o1 = ++i;
  }
  if (open) hunks.push(open);
  return hunks.length ? { orig, corr, hunks } : null;
}

const stripPunct = (w: string) => w.replace(/[.,;:!?]+$/, "");

/** The corrected sentence with only `keep` put back to the student's version: exactly one mistake left. */
function oneMistake(d: Diff, keep: Hunk): { tokens: string[]; wrongIndex: number } {
  const tokens = [...d.corr.slice(0, keep.c0), ...d.orig.slice(keep.o0, keep.o1), ...d.corr.slice(keep.c1)];
  return { tokens, wrongIndex: keep.o1 > keep.o0 ? keep.c0 : -1 };
}

let seq = 0;
const nextId = (p: string) => `${p}-${Date.now().toString(36)}-${seq++}`;

const OBJECTIVE_SETS = [
  ["TRUE", "FALSE", "NOT GIVEN"],
  ["YES", "NO", "NOT GIVEN"],
];

/** Reading/Listening cards hold "question\nYour answer: X" -> "right answer". */
function objectiveExercise(card: VaultCard): ChooseExercise | null {
  const [question, givenLine] = card.original_text.split(/\nYour answer:\s*/);
  const correct = card.corrected_text.trim();
  if (!question || !correct) return null;
  const given = (givenLine ?? "").trim();
  const set = OBJECTIVE_SETS.find((s) => s.includes(correct.toUpperCase()));
  let wrong: string[];
  if (set) wrong = set.filter((o) => o !== correct.toUpperCase());
  else {
    wrong = [given && given !== "(blank)" ? given : ""];
    if (!/\d/.test(correct)) wrong.push(...confusablesFor(correct));
    // A near-miss spelling helps on spelling and number questions.
    if (/\d/.test(correct)) {
      // Numbers and times: change one digit, the classic Listening trap (15 vs 50).
      const digits = [...correct].map((c, k) => (/\d/.test(c) ? k : -1)).filter((k) => k >= 0);
      for (const k of digits.slice(-1)) wrong.push(correct.slice(0, k) + String((Number(correct[k]) + 5) % 10) + correct.slice(k + 1));
    } else if (correct.length > 3) wrong.push(correct.slice(0, -1), `${correct}s`);
  }
  const picked = set ? { options: set, answer: set.indexOf(correct.toUpperCase()) } : withAnswer(correct, wrong, 3);
  const { options, answer } = picked;
  if (options.length < 2) return null;
  return {
    id: nextId("obj"),
    kind: "choose",
    prompt: "Answer it again",
    question: question.trim(),
    options,
    answer,
    explanation: card.explanation ?? `The answer is "${correct}".`,
    vaultId: card.id,
    origin: "mine",
  };
}

export function isObjectiveCard(card: VaultCard): boolean {
  return card.module === "reading" || card.module === "listening" || /\nYour answer:/.test(card.original_text);
}

function chooseFrom(card: VaultCard, d: Diff | null): ChooseExercise | null {
  const wrong = [card.original_text];
  const single = d?.hunks.find((h) => h.c1 - h.c0 === 1);
  if (d && single) {
    // A third option: the corrected sentence with a different wrong word in one slot.
    const alt = confusablesFor(stripPunct(d.corr[single.c0]), d.orig[single.o0]).find((w) => norm(w) !== norm(d.orig[single.o0] ?? ""));
    const tail = d.corr[single.c0].match(/[.,;:!?]+$/)?.[0] ?? "";
    if (alt) wrong.push([...d.corr.slice(0, single.c0), `${alt}${tail}`, ...d.corr.slice(single.c1)].join(" "));
  }
  const { options, answer } = withAnswer(card.corrected_text, wrong, 3);
  if (options.length < 2 || options.some((o) => !normSentence(o))) return null;
  // Vault cards are often a phrase ("intellectual things"), not a whole sentence.
  const prompt = words(card.corrected_text).length >= 4 ? "Pick the correct sentence" : "Pick the better wording";
  return { id: nextId("choose"), kind: "choose", prompt, options, answer, explanation: card.explanation ?? undefined, vaultId: card.id, origin: "mine" };
}

function gapFrom(card: VaultCard, d: Diff): GapExercise | null {
  // The smallest replacement hunk makes the clearest gap.
  const h = [...d.hunks].filter((x) => x.c1 > x.c0 && x.c1 - x.c0 <= 3).sort((x, y) => x.c1 - x.c0 - (y.c1 - y.c0))[0];
  if (!h) return null;
  const span = d.corr.slice(h.c0, h.c1);
  const answerText = stripPunct(span.join(" "));
  const trailing = span[span.length - 1].match(/[.,;:!?]+$/)?.[0] ?? "";
  const origSpan = stripPunct(d.orig.slice(h.o0, h.o1).join(" "));
  const wrong = [origSpan, ...(span.length === 1 ? confusablesFor(answerText, origSpan) : [])];
  const { options, answer } = withAnswer(answerText, wrong, 4);
  if (options.length < 2) return null;
  const rest = d.corr.slice(h.c1).join(" ");
  return {
    id: nextId("gap"),
    kind: "gap",
    prompt: "Fill the gap",
    before: d.corr.slice(0, h.c0).join(" "),
    // Punctuation that was glued to the gap word stays right after the gap.
    after: trailing ? `${trailing}${rest ? ` ${rest}` : ""}` : rest,
    options,
    answer,
    explanation: card.explanation ?? undefined,
    vaultId: card.id,
    origin: "mine",
  };
}

function tapFixFrom(card: VaultCard, d: Diff): TapFixExercise | null {
  // Needs a hunk where one wrong word became one or two right words.
  const h = d.hunks.find((x) => x.o1 - x.o0 === 1 && x.c1 - x.c0 >= 1 && x.c1 - x.c0 <= 2);
  if (!h) return null;
  const { tokens, wrongIndex } = oneMistake(d, h);
  if (tokens.length > 18 || wrongIndex < 0) return null;
  const fix = stripPunct(d.corr.slice(h.c0, h.c1).join(" "));
  const wrongWord = stripPunct(d.orig[h.o0]);
  const { options, answer } = withAnswer(fix, [wrongWord, ...confusablesFor(fix, wrongWord)], 3);
  if (options.length < 2) return null;
  return { id: nextId("tap"), kind: "tap_fix", prompt: "Tap the mistake", tokens, wrongIndex, options, answer, explanation: card.explanation ?? undefined, vaultId: card.id, origin: "mine" };
}

function buildFrom(card: VaultCard, d: Diff | null): BuildExercise | null {
  const tiles = words(card.corrected_text);
  if (tiles.length < 3 || tiles.length > 14) return null;
  const FILLERS = new Set(["um", "uh", "er", "erm", "like", "so", "well", "basically", "actually"]);
  const removed = d ? d.hunks.flatMap((h) => d.orig.slice(h.o0, h.o1)) : [];
  const extra = removed
    .map(stripPunct)
    .filter((w) => w && !FILLERS.has(norm(w)) && !tiles.some((t) => norm(t) === norm(w)))
    .slice(0, 2);
  return { id: nextId("build"), kind: "build", prompt: "Build the Band 8 sentence", answer: tiles, extra, explanation: card.explanation ?? undefined, vaultId: card.id, origin: "mine" };
}

function sayFrom(card: VaultCard): SayExercise | null {
  const n = words(card.corrected_text).length;
  if (n < 2 || n > 28) return null;
  return { id: nextId("say"), kind: "say", prompt: "Say it out loud", sentence: card.corrected_text, explanation: card.explanation ?? undefined, vaultId: card.id, origin: "mine" };
}

/** Every exercise one card can give, best first for its module. */
export function exercisesForCard(card: VaultCard): Exercise[] {
  if (!isUsableCard(card)) return [];
  if (isObjectiveCard(card)) {
    const ex = objectiveExercise(card);
    return ex ? [ex] : [];
  }
  const d = diff(card.original_text, card.corrected_text);
  const speaking = card.module === "speaking" || card.item_type === "pronunciation" || card.item_type === "fluency";
  const list: (Exercise | null)[] = speaking
    ? [sayFrom(card), d ? gapFrom(card, d) : null, chooseFrom(card, d), buildFrom(card, d)]
    : [d ? tapFixFrom(card, d) : null, d ? gapFrom(card, d) : null, chooseFrom(card, d), buildFrom(card, d)];
  return list.filter((e): e is Exercise => e != null);
}

/**
 * Picks up to `count` exercises from the cards, rotating exercise types so a lesson
 * feels varied: each card gives its first type, then its second, and so on.
 */
export function exercisesFromCards(cards: VaultCard[], count: number): Exercise[] {
  const perCard = cards.map(exercisesForCard).filter((l) => l.length);
  const out: Exercise[] = [];
  const kindsUsed = new Map<string, number>();
  for (let round = 0; out.length < count && perCard.some((l) => l.length > round); round++) {
    for (const list of perCard) {
      if (out.length >= count) break;
      // Prefer a type used least so far among this card's remaining options.
      const rest = list.slice(round);
      if (!rest.length) continue;
      const pick = rest.reduce((best, e) => ((kindsUsed.get(e.kind) ?? 0) < (kindsUsed.get(best.kind) ?? 0) ? e : best), rest[0]);
      list.splice(list.indexOf(pick), 1);
      list.splice(round, 0, pick);
      out.push(pick);
      kindsUsed.set(pick.kind, (kindsUsed.get(pick.kind) ?? 0) + 1);
    }
  }
  return out;
}

/** Checks a built sentence against the answer tiles (case and punctuation don't matter). */
export function buildMatches(answer: string[], built: string[]): boolean {
  return normSentence(answer.join(" ")) === normSentence(built.join(" "));
}
