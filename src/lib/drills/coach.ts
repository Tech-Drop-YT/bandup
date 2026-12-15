/**
 * Coach items -> exercises. A coach item is what the `drills` Edge Function (action "coach")
 * or the built-in concept library writes; the lesson screen only knows Exercises.
 */
import type { Module } from "@/lib/dashboard";
import { exercisesForCard, normSentence, shuffle } from "./generate";
import type { CoachItem, Exercise, VaultCard } from "./types";

let seq = 0;
const nextId = (p: string) => `${p}-${Date.now().toString(36)}-${seq++}`;

/** Stable key of an item, used to avoid showing the same item again soon. */
export function itemKey(item: CoachItem): string {
  switch (item.type) {
    case "fix":
      return normSentence(item.right);
    case "choose":
      return normSentence(`${item.question ?? ""} ${item.answer}`);
    case "match":
      return normSentence(item.pairs.map((p) => p.join(" ")).join(" "));
    case "say":
      return normSentence(item.text);
    case "listen":
      return normSentence(`${item.text} ${item.answer}`);
  }
}

/** Exercise kinds for "fix" items, rotated so a round never feels like the same task four times. */
const FIX_KINDS: Record<string, Exercise["kind"][]> = {
  speaking: ["say", "gap", "build", "tap_fix", "choose"],
  default: ["tap_fix", "gap", "build", "choose"],
};

/** Turns coach items into exercises. `origin` marks them as fresh practice, not the student's own slip. */
export function itemsToExercises(items: CoachItem[], module: Module): (Exercise & { key: string })[] {
  const out: (Exercise & { key: string })[] = [];
  const kinds = FIX_KINDS[module] ?? FIX_KINDS.default;
  let fixIndex = 0;
  for (const item of items) {
    const key = itemKey(item);
    switch (item.type) {
      case "fix": {
        const card: VaultCard = { id: `fresh-${seq++}`, module, item_type: "grammar", original_text: item.wrong, corrected_text: item.right, explanation: item.why, skill_tag: null };
        const options = exercisesForCard(card).filter((e) => module === "speaking" || e.kind !== "say");
        const want = kinds[fixIndex++ % kinds.length];
        const pick = options.find((e) => e.kind === want) ?? options[0];
        if (pick) out.push({ ...pick, vaultId: undefined, origin: "fresh", explanation: item.why || pick.explanation, key });
        break;
      }
      case "choose": {
        const options = shuffle(item.options);
        const answer = options.indexOf(item.answer);
        if (answer < 0 || options.length < 2) break;
        out.push({ id: nextId("cc"), kind: "choose", prompt: item.prompt || "Pick the right answer", question: item.question, options, answer, explanation: item.why, origin: "fresh", key });
        break;
      }
      case "match": {
        if (item.pairs.length < 2) break;
        out.push({ id: nextId("cm"), kind: "match", prompt: item.prompt || "Match the pairs", pairs: item.pairs.slice(0, 5), explanation: item.why, origin: "fresh", key });
        break;
      }
      case "say": {
        if (!item.text.trim()) break;
        out.push({ id: nextId("cs"), kind: "say", prompt: item.text.trim().split(/\s+/).length <= 2 ? "Say this word" : "Say it out loud", sentence: item.text, tip: item.tip, explanation: item.tip, origin: "fresh", key });
        break;
      }
      case "listen": {
        const options = shuffle(item.options);
        const answer = options.indexOf(item.answer);
        if (answer < 0 || options.length < 2) break;
        out.push({ id: nextId("cl"), kind: "listen", prompt: "Listen and pick", audio: item.text, question: item.question, options, answer, explanation: item.why, origin: "fresh", key });
        break;
      }
    }
  }
  return out;
}

/** Validates a coach item from the network (the shape is checked again on the server). */
export function isCoachItem(v: unknown): v is CoachItem {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  const str = (x: unknown) => typeof x === "string" && x.trim().length > 0;
  const strs = (x: unknown) => Array.isArray(x) && x.length >= 2 && x.every(str);
  switch (o.type) {
    case "fix":
      return str(o.wrong) && str(o.right) && normSentence(String(o.wrong)) !== normSentence(String(o.right));
    case "choose":
    case "listen":
      return strs(o.options) && str(o.answer) && (o.options as string[]).includes(String(o.answer)) && (o.type === "choose" || str(o.text));
    case "match":
      return Array.isArray(o.pairs) && o.pairs.length >= 2 && o.pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every(str));
    case "say":
      return str(o.text);
    default:
      return false;
  }
}
