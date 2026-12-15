/**
 * Fix-it lessons: picks the student's Mistake Vault cards for one mistake pattern, asks the
 * `drills` Edge Function for fresh sentences on the same rule, and mixes both into a short
 * lesson. Works on the phone alone (vault cards only) when the AI isn't reachable.
 */
import { generateDrills } from "@/lib/backend";
import { humanizeTag, MODULES, type Module } from "@/lib/dashboard";
import { getSupabase } from "@/lib/supabase";
import { SAMPLE_VAULT_CARDS } from "@/content/drillSamples";
import { useAuthStore } from "@/store/useAuthStore";
import { todayKey } from "@/store/useRoadmapStore";
import { exercisesForCard, exercisesFromCards, shuffle } from "./generate";
import { vaultRowToCard } from "./vaultRow";
import type { ChooseExercise, DrillSource, Exercise, Lesson, VaultCard } from "./types";
import { noteStudiedToday } from "@/lib/reminders";

export const LESSON_SIZE = 8;

export type LessonRequest = {
  /** Weakness / vault skill tag to practise. */
  tag?: string | null;
  module?: Module | null;
  /** Practise the mistakes saved from one report. */
  attemptId?: string | null;
};

/** Readable rule per common tag, used when neither the AI nor the card explains it. */
const TAG_RULES: Record<string, string> = {
  subject_verb_agreement: "Match the verb to its subject: plural subjects take plural verbs.",
  writing_subject_verb_agreement: "Match the verb to its subject: plural subjects take plural verbs.",
  articles_prepositions: "Check the small words: a / an / the and the right preposition.",
  writing_articles_prepositions: "Check the small words: a / an / the and the right preposition.",
  writing_tense_errors: "Keep tenses consistent and use the past for finished times.",
  word_choice: "Pick the precise word, not the general one.",
  writing_vocabulary_precision: "Pick the precise word, not the general one.",
  filler_words: "Swap fillers like 'um' and 'like' for a short silent pause.",
  true_false_not_given: "FALSE contradicts the passage; NOT GIVEN is simply not mentioned.",
};

// "*": rows from the older app keep the fix in other columns (see vaultRowToCard).
const SELECT = "*";

async function fetchCards(req: LessonRequest): Promise<VaultCard[]> {
  const sb = getSupabase();
  const userId = useAuthStore.getState().user?.id;
  if (!sb || !userId) return [];
  const base = () => sb.from("mistake_vault").select(SELECT).eq("user_id", userId).eq("is_archived", false);
  const run = async (q: ReturnType<typeof base>) => {
    const { data, error } = await q.order("due_date", { ascending: true }).limit(12);
    if (error) console.warn("[drills] vault", error.message);
    return ((data ?? []) as Record<string, unknown>[]).map((r) => vaultRowToCard(r)).filter((c): c is VaultCard => c != null);
  };
  if (req.attemptId) {
    const rows = await run(base().eq("source_attempt_id", req.attemptId));
    if (rows.length) return rows;
  }
  if (req.tag) {
    // Tags differ a little between sources ("writing_subject_verb_agreement" vs "subject_verb_agreement").
    const bare = req.tag.replace(/^(writing|speaking|reading|listening)_/, "").replace(/[^a-z0-9_]/gi, "");
    const safe = req.tag.replace(/[^a-z0-9_]/gi, "");
    const rows = await run(base().or(`skill_tag.eq.${safe},skill_tag.eq.${bare},skill_tag.ilike.*${bare}*`));
    if (rows.length) return rows;
  }
  if (req.module) {
    const rows = await run(base().eq("module", req.module).lte("due_date", todayKey()));
    if (rows.length) return rows;
    const any = await run(base().eq("module", req.module));
    if (any.length) return any;
  }
  return run(base().lte("due_date", todayKey()));
}

function mostCommon<T>(list: T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Fresh AI items -> exercises, one per item, rotating types. */
function freshExercises(module: Module, pairs: { wrong: string; right: string; explanation: string }[], questions: { question: string; options: string[]; answer: string; explanation: string }[]): Exercise[] {
  const out: Exercise[] = [];
  questions.forEach((q, i) => {
    const options = shuffle(q.options);
    const ex: ChooseExercise = { id: `fresh-q-${i}-${Date.now()}`, kind: "choose", prompt: "New question, same skill", question: q.question, options, answer: options.indexOf(q.answer), explanation: q.explanation, origin: "fresh" };
    if (ex.answer >= 0) out.push(ex);
  });
  const kinds = module === "speaking" ? ["say", "gap", "choose", "build", "tap_fix"] : ["tap_fix", "gap", "build", "choose", "say"];
  pairs.forEach((p, i) => {
    const card: VaultCard = { id: `fresh-${i}`, module, item_type: "grammar", original_text: p.wrong, corrected_text: p.right, explanation: p.explanation, skill_tag: null };
    const options = exercisesForCard(card);
    if (module !== "speaking") {
      // A writing lesson gets one "say it" at most, near the end, to fix the rule by ear too.
      const say = options.find((e) => e.kind === "say");
      if (say && i !== pairs.length - 1) options.splice(options.indexOf(say), 1);
    }
    const want = kinds[i % kinds.length];
    const pick = options.find((e) => e.kind === want) ?? options[0];
    if (pick) out.push({ ...pick, vaultId: undefined, origin: "fresh" });
  });
  return out;
}

/** Interleaves two lists: a, b, a, b, ... */
function interleave<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

/** Builds a lesson. Never throws: falls back to sample cards when there is nothing to practise. */
export async function buildLesson(req: LessonRequest): Promise<Lesson> {
  let cards = await fetchCards(req).catch(() => [] as VaultCard[]);
  let sample = false;
  if (!cards.length) {
    sample = true;
    const bare = req.tag?.replace(/^(writing|speaking|reading|listening)_/, "");
    const byTag = SAMPLE_VAULT_CARDS.filter((c) => bare && c.skill_tag?.includes(bare));
    const byModule = SAMPLE_VAULT_CARDS.filter((c) => c.module === req.module);
    cards = byTag.length ? byTag : byModule.length ? byModule : SAMPLE_VAULT_CARDS;
  }

  const module: Module = req.module && MODULES.includes(req.module) ? req.module : ((mostCommon(cards.map((c) => c.module)) as Module | undefined) ?? "writing");
  const tag = req.tag ?? mostCommon(cards.map((c) => c.skill_tag).filter((t): t is string => !!t)) ?? null;
  // Cards of the lesson's pattern first.
  const focus = [...cards].sort((a, b) => Number(b.skill_tag === tag) - Number(a.skill_tag === tag));

  let rule = "";
  let fresh: Exercise[] = [];
  if (!sample && getSupabase()) {
    try {
      const ai = await generateDrills({
        module,
        skill_tag: tag,
        examples: focus.slice(0, 5).map((c) => ({ original_text: c.original_text, corrected_text: c.corrected_text, explanation: c.explanation })),
        count: 4,
      });
      rule = ai.rule;
      fresh = freshExercises(module, ai.pairs, ai.questions);
    } catch (e) {
      console.warn("[drills] AI items unavailable, using vault cards only", e instanceof Error ? e.message : e);
    }
  }

  const mineCount = Math.max(LESSON_SIZE - fresh.length, Math.min(4, LESSON_SIZE));
  const mine = exercisesFromCards(focus, mineCount);
  let exercises = interleave(mine, fresh).slice(0, LESSON_SIZE);
  // Too few? Let cards give a second exercise type each.
  if (exercises.length < 4) exercises = interleave(exercisesFromCards(focus, LESSON_SIZE), fresh).slice(0, LESSON_SIZE);

  const tagName = tag ? humanizeTag(tag.replace(/^(writing|speaking|reading|listening)_/, "")) : `${humanizeTag(module)} mistakes`;
  return {
    module,
    skillTag: tag,
    title: tagName,
    rule: rule || (tag ? TAG_RULES[tag] : undefined) || focus.find((c) => c.explanation)?.explanation || "Spot the mistake, fix it, and say the fixed version.",
    exercises,
    ai: fresh.length > 0,
  };
}

/** XP for a lesson (same formula as public.complete_drill_session). */
export function lessonXp(exercises: number, correctFirstTry: number, mistakes: number): number {
  const perfect = mistakes === 0 && correctFirstTry === exercises;
  return Math.min(correctFirstTry * 10 + Math.max(exercises - correctFirstTry, 0) * 5 + (perfect ? 20 : 0), 400);
}

export type LessonResult = {
  module: Module;
  skillTag: string | null;
  source: DrillSource;
  exercises: number;
  correctFirstTry: number;
  mistakes: number;
  durationSeconds: number;
  /** vault id -> SM-2 quality (5 = right first time, 2 = needed a retry). */
  vault: Record<string, number>;
};

/** Saves the lesson (XP, streak, weakness tracker, vault dates). Returns server totals, or null when not saved. */
export async function finishLesson(r: LessonResult): Promise<{ xp: number; xp_total: number; streak_count: number } | null> {
  noteStudiedToday();
  const sb = getSupabase();
  if (!sb || !useAuthStore.getState().user) return null;
  const vault = Object.entries(r.vault)
    .filter(([id]) => !id.startsWith("sample-") && !id.startsWith("fresh-"))
    .map(([id, quality]) => ({ id, quality }));
  const { data, error } = await sb.rpc("complete_drill_session", {
    p_module: r.module,
    p_skill_tag: r.skillTag,
    p_source: r.source,
    p_exercises: r.exercises,
    p_correct: r.correctFirstTry,
    p_mistakes: r.mistakes,
    p_duration: Math.round(r.durationSeconds),
    p_vault: vault,
  });
  if (error) {
    console.warn("[drills] save failed", error.message);
    return null;
  }
  void useAuthStore.getState().refreshProfile();
  return data as { xp: number; xp_total: number; streak_count: number };
}
