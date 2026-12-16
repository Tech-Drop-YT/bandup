/**
 * Fix-it coach lessons: picks the student's Mistake Vault cards for one mistake pattern, finds
 * the rule behind them, teaches it on a lesson card, then runs a mini test and new-scenario
 * rounds until the rule is mastered. The `drills` Edge Function (action "coach") writes the
 * lesson and fresh items; the built-in concept library (src/content/coachConcepts.ts) keeps
 * it working on the phone alone.
 */
import { coachLesson } from "@/lib/backend";
import { humanizeTag, MODULES, type Module } from "@/lib/dashboard";
import { getSupabase } from "@/lib/supabase";
import { SAMPLE_VAULT_CARDS } from "@/content/drillSamples";
import { useAuthStore } from "@/store/useAuthStore";
import { todayKey } from "@/store/useRoadmapStore";
import { CONCEPTS, conceptById, conceptFor } from "@/content/coachConcepts";
import { useCoachStore } from "@/store/useCoachStore";
import { useReportStore } from "@/store/useReportStore";
import { exercisesFromCards, isObjectiveCard, shuffle } from "./generate";
import { isCoachItem, itemKey, itemsToExercises } from "./coach";
import { vaultRowToCard } from "./vaultRow";
import type { CoachPlan, DrillSource, Exercise, Lesson, VaultCard } from "./types";
import { noteStudiedToday } from "@/lib/reminders";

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

/** Interleaves two lists: a, b, a, b, ... */
function interleave<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

/** Exercises per round: the mini test and each new scenario. */
export const ROUND_SIZE = 4;
/** Right first time out of ROUND_SIZE to pass a round. */
export const ROUND_PASS = 3;
/** Passed rounds needed to call a rule mastered (the mini test plus one new scenario). */
export const ROUNDS_TO_MASTER = 2;
/** After this many rounds the lesson ends anyway and the rule comes back another day. */
export const MAX_ROUNDS = 5;

type Keyed = Exercise & { key?: string };

/** Local practice for a concept, least recently seen first. */
function localPool(conceptId: string, module: Module, exclude: Set<string>): Keyed[] {
  const concept = conceptById(conceptId) ?? CONCEPTS[0];
  const seen = seenFor();
  const items = shuffle(concept.items).filter((i) => !exclude.has(itemKey(i)));
  // Never-seen items first, then the ones seen longest ago.
  items.sort((a, b) => seen.lastIndexOf(itemKey(a)) - seen.lastIndexOf(itemKey(b)));
  return itemsToExercises(items, module);
}

/** Pronunciation words from a cached Speaking report, as "mine" say-it exercises. */
function reportExtras(attemptId: string | null | undefined): { words: { word: string; phonetic_tip: string }[]; exercises: Exercise[] } {
  const report = attemptId ? useReportStore.getState().reports[attemptId] : undefined;
  if (report?.kind !== "speaking") return { words: [], exercises: [] };
  const words = (report.data.pronunciation_drill_words ?? []).filter((w) => w.word?.trim()).slice(0, 4);
  const exercises = itemsToExercises(
    words.map((w) => ({ type: "say" as const, text: w.word, tip: w.phonetic_tip })),
    "speaking",
  ).map((e) => ({ ...e, origin: "mine" as const }));
  return { words, exercises };
}

/** Items this account has seen recently (never another account's). */
function seenFor(): string[] {
  return useCoachStore.getState().seen[useAuthStore.getState().user?.id ?? "guest"] ?? [];
}

/** Builds a coach lesson. Never throws: falls back to the built-in concept library. */
export async function buildLesson(req: LessonRequest): Promise<Lesson> {
  // Seen-item history lives in AsyncStorage; wait for it so the first lesson avoids repeats too.
  if (!useCoachStore.persist.hasHydrated()) await useCoachStore.persist.rehydrate();
  let cards = await fetchCards(req).catch(() => [] as VaultCard[]);
  let sample = false;
  if (!cards.length) {
    sample = true;
    const bare = req.tag?.replace(/^(writing|speaking|reading|listening)_/, "");
    const byTag = SAMPLE_VAULT_CARDS.filter((c) => bare && c.skill_tag?.includes(bare));
    const byModule = SAMPLE_VAULT_CARDS.filter((c) => c.module === req.module);
    cards = byTag.length ? byTag : byModule.length ? byModule : [];
  }

  const module: Module = req.module && MODULES.includes(req.module) ? req.module : ((mostCommon(cards.map((c) => c.module)) as Module | undefined) ?? "writing");
  const tag = req.tag ?? mostCommon(cards.map((c) => c.skill_tag).filter((t): t is string => !!t)) ?? null;
  // Cards of the lesson's pattern first.
  const focus = [...cards].sort((a, b) => Number(b.skill_tag === tag) - Number(a.skill_tag === tag));
  const extras = reportExtras(req.attemptId);
  const pronunciationLesson = extras.words.length > 0 && (!tag || /pronunciation/.test(tag));
  const concept = conceptFor(pronunciationLesson ? "pronunciation" : tag, module);

  // Reading/Listening mistakes are never asked again word for word: the lesson card shows the
  // slip, and practice uses new passages. Writing/Speaking slips become fix-it exercises.
  const objectiveSlip = focus.find(isObjectiveCard);
  const ownCards = focus.filter((c) => !isObjectiveCard(c));
  const firstOwn = ownCards[0];
  const yourMistake = objectiveSlip
    ? (() => {
        const [q, given] = objectiveSlip.original_text.split(/\nYour answer:\s*/);
        return { wrong: `${q.trim()}\nYour answer: ${(given ?? "").trim() || "(blank)"}`, right: objectiveSlip.corrected_text, why: objectiveSlip.explanation ?? undefined };
      })()
    : firstOwn
      ? { wrong: firstOwn.original_text, right: firstOwn.corrected_text, why: firstOwn.explanation ?? undefined }
      : undefined;

  let plan: CoachPlan = { concept: concept.name, category: concept.category, teach: concept.teach, reteach: concept.reteach, yourMistake: sample ? undefined : yourMistake };
  let fresh: Keyed[] = [];
  if (getSupabase() && useAuthStore.getState().user) {
    try {
      const ai = await coachLesson({
        module,
        skill_tag: tag,
        concept_hint: concept.name,
        examples: focus.slice(0, 5).map((c) => ({ original_text: c.original_text, corrected_text: c.corrected_text, explanation: c.explanation })),
        pronunciation_words: extras.words,
        avoid: seenFor().slice(-40),
        count: 10,
      });
      const items = (ai.items ?? []).filter(isCoachItem);
      if (ai.teach?.explain && ai.concept) {
        plan = {
          concept: ai.concept,
          category: ai.category ?? concept.category,
          teach: { ...concept.teach, ...ai.teach, examples: ai.teach.examples?.length ? ai.teach.examples : concept.teach.examples },
          reteach: ai.reteach?.explain ? { ...concept.reteach, ...ai.reteach, examples: ai.reteach.examples?.length ? ai.reteach.examples : concept.reteach.examples } : concept.reteach,
          yourMistake: plan.yourMistake,
        };
      }
      fresh = itemsToExercises(items, module);
    } catch (e) {
      console.warn("[drills] coach AI unavailable, using the built-in lesson", e instanceof Error ? e.message : e);
    }
  }

  const freshKeys = new Set(fresh.map((e) => e.key ?? ""));
  const pool: Keyed[] = [...fresh, ...localPool(concept.id, module, freshKeys)];
  // Round 1 (mini test): up to 2 of the student's own slips, the rest new items.
  // Sample cards (no mistakes saved yet) aren't the student's own, so they aren't badged "Your mistake".
  const own = exercisesFromCards(ownCards, 2).map((e) => (sample ? { ...e, origin: "fresh" as const, vaultId: undefined } : e));
  const mine = [...extras.exercises, ...own].slice(0, 2);
  const firstRound = interleave(pool.splice(0, ROUND_SIZE - mine.length), mine).slice(0, ROUND_SIZE);

  const tagName = plan.concept || (tag ? humanizeTag(tag.replace(/^(writing|speaking|reading|listening)_/, "")) : `${humanizeTag(module)} mistakes`);
  return {
    module,
    skillTag: tag,
    title: tagName,
    rule: plan.teach.tip || (tag ? TAG_RULES[tag] : undefined) || "Spot the mistake, fix it, and say the fixed version.",
    exercises: firstRound,
    ai: fresh.length > 0,
    coach: plan,
    pool,
    conceptId: concept.id,
  };
}

/**
 * The next new-scenario round. Draws from the lesson's pool; when it runs low, asks the AI for
 * more items on the same rule (avoiding everything already shown), then the built-in bank.
 */
export async function nextRound(lesson: Lesson, shown: Set<string>): Promise<Exercise[]> {
  const unused = (list: Keyed[]) => list.filter((e) => !e.key || !shown.has(e.key));
  let pool = unused(lesson.pool as Keyed[]);
  if (pool.length < ROUND_SIZE && lesson.ai && getSupabase()) {
    try {
      const ai = await coachLesson({
        module: lesson.module,
        skill_tag: lesson.skillTag,
        concept_hint: lesson.coach.concept,
        examples: [],
        avoid: [...shown, ...seenFor().slice(-30)].slice(-60),
        count: 6,
        items_only: true,
      });
      const queued = new Set(pool.map((e) => e.key));
      const more = unused(itemsToExercises((ai.items ?? []).filter(isCoachItem), lesson.module)).filter((e) => {
        if (!e.key || queued.has(e.key)) return false;
        queued.add(e.key);
        return true;
      });
      pool = [...pool, ...more];
    } catch (e) {
      console.warn("[drills] more coach items unavailable", e instanceof Error ? e.message : e);
    }
  }
  if (pool.length < ROUND_SIZE) pool = [...pool, ...localPool(lesson.conceptId, lesson.module, new Set([...shown, ...pool.map((e) => e.key ?? "")]))];
  // Everything seen in this lesson already: allow repeats, but as a different exercise when possible.
  if (pool.length < ROUND_SIZE) pool = [...pool, ...localPool(lesson.conceptId, lesson.module, new Set())];
  const round = pool.slice(0, ROUND_SIZE);
  lesson.pool = pool.slice(ROUND_SIZE);
  return round;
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
