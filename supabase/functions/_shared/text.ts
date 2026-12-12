// Deterministic text checks used before any AI call (anti-gaming) and for word stats.

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-zÀ-ɏ']+/g) ?? [])
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

const VOWELS = /[aeiouy]/;

export type GamingCheck = { ok: true } | { ok: false; reason: string };

/**
 * Hard anti-gaming gate for Writing. Fails on fewer than 15 unique words,
 * a unique-word ratio under 0.30, keyboard mashing, or a copied prompt.
 */
export function checkWritingAttempt(essay: string, promptText = ""): GamingCheck {
  const words = tokenize(essay);
  const unique = new Set(words);
  if (unique.size < 15) return { ok: false, reason: "too_few_unique_words" };
  if (unique.size / words.length < 0.3) return { ok: false, reason: "repetitive_text" };
  if (looksLikeGibberish(essay, words)) return { ok: false, reason: "gibberish" };
  if (promptText && copiedFromPrompt(words, tokenize(promptText))) return { ok: false, reason: "copied_prompt" };
  return { ok: true };
}

export function looksLikeGibberish(text: string, words = tokenize(text)): boolean {
  if (words.length === 0) return true;
  const noVowel = words.filter((w) => w.length > 2 && !VOWELS.test(w)).length / words.length;
  const avgLen = words.reduce((a, w) => a + w.length, 0) / words.length;
  const longRuns = /(.)\1{3,}/.test(text.toLowerCase());
  const repeatedPhrase = /(\b\w+\b(?:\s+\b\w+\b){1,4})(?:\s+\1){2,}/i.test(text);
  // Real English prose leans on short function words; mashed keys rarely contain them.
  const FUNCTION_WORDS = new Set(["the", "a", "an", "and", "of", "to", "in", "is", "are", "that", "it", "for", "on", "with", "as", "this", "be", "i", "they", "we", "can", "not", "or"]);
  const functionShare = words.filter((w) => FUNCTION_WORDS.has(w)).length / words.length;
  return noVowel > 0.25 || avgLen > 11 || avgLen < 2.5 || longRuns || repeatedPhrase || (words.length >= 30 && functionShare < 0.05);
}

/** True when most of the essay's 3-word sequences appear verbatim in the prompt. */
function copiedFromPrompt(essay: string[], prompt: string[]): boolean {
  if (essay.length < 3 || prompt.length < 3) return false;
  const grams = (ws: string[]) => {
    const set = new Set<string>();
    for (let i = 0; i + 2 < ws.length; i++) set.add(`${ws[i]} ${ws[i + 1]} ${ws[i + 2]}`);
    return set;
  };
  const promptGrams = grams(prompt);
  const essayGrams = [...grams(essay)];
  const copied = essayGrams.filter((g) => promptGrams.has(g)).length;
  return copied / essayGrams.length > 0.6;
}

/** Collapses whitespace and curly quotes so model quotes can be matched against the essay. */
export function normalizeForMatch(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const FILLERS = ["um", "umm", "uh", "uhh", "er", "erm", "ah", "hmm", "like", "you know", "i mean", "actually", "basically", "sort of", "kind of", "literally", "so yeah"];

/** Counts filler words in a verbatim transcript. "like" is counted only when used as a filler-ish aside. */
export function analyzeFillers(transcript: string): { count: number; words_detected: string[]; per_word: Record<string, number> } {
  const lower = ` ${transcript.toLowerCase().replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ")} `;
  const perWord: Record<string, number> = {};
  for (const f of FILLERS) {
    let pattern = ` ${f} `;
    if (f === "like") pattern = " like "; // approximate; the examiner prompt refines this
    let idx = lower.indexOf(pattern);
    let n = 0;
    while (idx !== -1) {
      n++;
      idx = lower.indexOf(pattern, idx + pattern.length - 1);
    }
    if (n > 0) perWord[f] = n;
  }
  // "like" as a verb ("I like football") isn't a filler: only count it beyond the first two uses.
  if (perWord.like) {
    perWord.like = Math.max(0, perWord.like - 2);
    if (perWord.like === 0) delete perWord.like;
  }
  const count = Object.values(perWord).reduce((a, b) => a + b, 0);
  return { count, words_detected: Object.keys(perWord), per_word: perWord };
}

export async function sha1Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
