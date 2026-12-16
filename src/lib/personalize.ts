/**
 * Per-user daily plan. Today's three Home path tasks are built from the student's own data
 * (weakness_tracker skill tags, latest band per skill) and saved once per day to
 * public.daily_roadmap, so a returning student resumes the same plan and progress.
 * If the row can't be saved (no trial/Pro while the paywall is paused), the plan is kept on
 * the phone for the day instead, so it still doesn't change between visits.
 */
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { MODULES, humanizeTag, latestBands, type Attempt, type Module, type PracticeTest, type RoadmapTask, type Weakness } from "@/lib/dashboard";
import { MOCK_MINUTES, SAMPLE_TESTS } from "@/content/practiceTests";
import { todayKey, useRoadmapStore } from "@/store/useRoadmapStore";

const LABEL: Record<Module, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };

/** Short path labels (2-3 words) and readable names per skill tag. */
const TAGS: Record<string, { short: string; name: string }> = {
  true_false_not_given: { short: "T/F/NG Drill", name: "True/False/Not Given" },
  detail_scanning: { short: "Scan Drill", name: "Detail Scanning" },
  sentence_completion: { short: "Gap Fill", name: "Sentence Completion" },
  summary_completion: { short: "Summary Fill", name: "Summary Completion" },
  inference: { short: "Inference Drill", name: "Inference" },
  map_labelling: { short: "Map Labels", name: "Map Labelling" },
  detail_listening: { short: "Detail Drill", name: "Detail Listening" },
  numbers_and_times: { short: "Numbers Drill", name: "Numbers & Times" },
  spelling_names: { short: "Spelling Drill", name: "Spelling Names" },
  form_completion: { short: "Form Fill", name: "Form Completion" },
  task_response: { short: "Essay Plan", name: "Task Response" },
  task_achievement: { short: "Task 1 Report", name: "Task Achievement" },
  coherence_cohesion: { short: "Linking Words", name: "Coherence & Cohesion" },
  lexical_resource: { short: "Vocab Boost", name: "Lexical Resource" },
  grammar_accuracy: { short: "Grammar Fix", name: "Grammatical Accuracy" },
  subject_verb_agreement: { short: "Grammar Fix", name: "Subject-Verb Agreement" },
  fluency_coherence: { short: "Fluency Run", name: "Fluency" },
  filler_words: { short: "Filler Cut", name: "Filler Words" },
  pronunciation: { short: "Sound Drill", name: "Pronunciation" },
};

function tagInfo(tag: string) {
  return TAGS[tag] ?? { short: humanizeTag(tag).split(" ").slice(0, 2).join(" "), name: humanizeTag(tag) };
}

function shortFromTest(module: Module, test: PracticeTest | undefined): string {
  if (module === "speaking") return "Cue Card";
  if (module === "writing") return /task 1|letter|chart/i.test(test?.title ?? "") ? "Task 1 Report" : "Essay Sprint";
  if (module === "listening" && test) return test.title.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).slice(-2).join(" ");
  return "Reading Drill";
}

function minutesFor(module: Module, test: PracticeTest | undefined): number {
  if (module === "writing") return /task 1|letter|chart/i.test(test?.title ?? "") ? 20 : 40;
  if (module === "speaking") return 12;
  if (module === "listening") return 8;
  return Math.max(5, Math.round((test?.questionCount ?? 5) * 1.5));
}

function dayNumber(d = new Date()): number {
  return Math.floor(d.getTime() / 86_400_000);
}

type Inputs = {
  attempts: Attempt[];
  weaknesses: Weakness[];
  tests: PracticeTest[];
  /** Quick Band Check scores, used until attempts exist. */
  diagnostic?: Partial<Record<Module, number>> | null;
  /** Days until the exam (null = no date or the date has passed). Shapes the plan's phase. */
  daysLeft?: number | null;
  /** The student's daily goal in minutes: short goals get a two-task plan. */
  dailyMinutes?: number;
  targetBand?: number;
};

/**
 * Where the student is in the run-up to the exam.
 * normal: no date or far off. final: the last 14 days, with full timed mocks on set days.
 * eve: the day before, light review only. exam: exam day, a short calm warm-up.
 */
export type ExamPhase = "normal" | "final" | "eve" | "exam";

/** Days before the exam that get a full timed mock in the final two weeks. */
export const MOCK_DAYS = [14, 10, 7, 4];

/** "80 min" -> "1 hr 20 min". */
export function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}

/** Signed whole days from today to the exam date (negative once it has passed), or null. */
export function daysToExam(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000);
}

export function examPhase(daysLeft: number | null | undefined): ExamPhase {
  if (daysLeft == null || daysLeft < 0) return "normal";
  if (daysLeft === 0) return "exam";
  if (daysLeft === 1) return "eve";
  if (daysLeft <= 14) return "final";
  return "normal";
}

/** One line under "Do this now" on Home explaining why the plan looks the way it does. */
export function phaseLine(daysLeft: number | null | undefined): string | null {
  const phase = examPhase(daysLeft);
  if (phase === "exam") return "Exam day: one calm warm-up, nothing new.";
  if (phase === "eve") return "Exam tomorrow: light review only, then rest.";
  if (phase === "final" && daysLeft != null) {
    const next = MOCK_DAYS.find((d) => d <= daysLeft);
    if (next === daysLeft) return `${daysLeft} days to go: today's plan includes a full timed mock.`;
    if (next == null) return `Final ${daysLeft} days: exam-style practice on your weak spots.`;
    const gap = daysLeft - next;
    return `Final ${daysLeft} days: exam-style practice. Next full mock in ${gap} ${gap === 1 ? "day" : "days"}.`;
  }
  return null;
}

/** Builds today's three tasks aimed at the student's lowest skills and weakest skill tags. */
export function buildPersonalizedTasks(inputs: Inputs): RoadmapTask[] {
  const { weaknesses, daysLeft, dailyMinutes } = inputs;
  const phase = examPhase(daysLeft);
  const weakest = [...weaknesses].sort((a, b) => a.accuracy_percent - b.accuracy_percent).find((w) => w.accuracy_percent < 90);
  const drill = weakest ? drillTask(weakest) : null;

  if (phase === "exam") {
    return [
      {
        title: "Warm-up",
        module: "speaking",
        minutes: 5,
        goal: "Warm Up Your English",
        focusReason: "Exam day. Flip through a few saved mistakes to get your English going, then go and do your best. No new practice today.",
        taskCount: 1,
        kind: "review",
      },
    ];
  }
  if (phase === "eve") {
    const review: RoadmapTask = {
      title: "Light Review",
      module: weakest?.module ?? "reading",
      minutes: 10,
      goal: "Review Your Saved Mistakes",
      focusReason: "Your exam is tomorrow. A quick look at the mistakes you've already fixed, nothing new and nothing timed. Then rest.",
      taskCount: 1,
      kind: "review",
    };
    return drill && weakest ? [{ ...drill, focusReason: `One last look at ${tagInfo(weakest.skill_tag).name} before tomorrow. Keep it light.` }, review] : [review];
  }

  const base = buildBaseTasks(inputs);
  const short = (dailyMinutes ?? 45) <= 20;
  if (phase === "final" && daysLeft != null && MOCK_DAYS.includes(daysLeft)) {
    const mock: RoadmapTask = {
      title: "Full Mock",
      module: "listening",
      minutes: MOCK_MINUTES,
      goal: "Sit a Full Timed Mock Exam",
      focusReason: `${daysLeft} days to go. All four skills under exam timing, so test day feels familiar. Take it when you have about ${fmtMinutes(MOCK_MINUTES)} free.`,
      taskCount: 4,
      kind: "mock",
    };
    return drill ? [drill, mock] : [mock];
  }
  let tasks = drill ? [drill, ...base.slice(0, 2)] : base;
  if (phase === "final" && daysLeft != null) {
    tasks = tasks.map((t) => (t.kind === "drill" ? t : { ...t, focusReason: `${t.focusReason ?? ""}. With ${daysLeft} days left, do it in one go without pausing, like the real test.`.trim() }));
  }
  return short ? tasks.slice(0, 2) : tasks;
}

function drillTask(weakest: Weakness): RoadmapTask {
  const info = tagInfo(weakest.skill_tag);
  return {
    title: info.short,
    module: weakest.module,
    minutes: 5,
    goal: `Fix Your ${info.name} Mistakes`,
    focusReason: `A 5-minute Fix-it lesson on the ${info.name} mistakes from your ${LABEL[weakest.module]} practice (${Math.round(weakest.accuracy_percent)}% right so far)`,
    taskCount: 8,
    skillTag: weakest.skill_tag,
    kind: "drill",
  };
}

/** Today's test tasks aimed at the student's lowest skills and weakest skill tags. */
function buildBaseTasks({ attempts, weaknesses, tests, diagnostic, targetBand }: Inputs): RoadmapTask[] {
  const bands = latestBands(attempts);
  for (const m of MODULES) if (bands[m] == null && diagnostic?.[m] != null) bands[m] = Number(diagnostic[m]);
  const pool = MODULES.flatMap((m) => {
    const rows = tests.filter((t) => t.module === m);
    return rows.length ? rows : SAMPLE_TESTS.filter((t) => t.module === m);
  });

  type Pick = { module: Module; tag?: string; accuracy?: number };
  const picks: Pick[] = [];
  const take = (p: Pick) => {
    if (picks.length < 3 && !picks.some((x) => x.module === p.module)) picks.push(p);
  };
  for (const w of [...weaknesses].sort((a, b) => a.accuracy_percent - b.accuracy_percent)) if (w.accuracy_percent < 90) take({ module: w.module, tag: w.skill_tag, accuracy: w.accuracy_percent });
  const byBand = MODULES.filter((m) => bands[m] != null).sort((a, b) => (bands[a] ?? 9) - (bands[b] ?? 9));
  for (const m of byBand) take({ module: m });
  for (const m of ["reading", "listening", "speaking", "writing"] as Module[]) take({ module: m });

  const day = dayNumber();
  const testTasks: RoadmapTask[] = picks.map(({ module, tag, accuracy }, i) => {
    const forModule = pool.filter((t) => t.module === module);
    const matching = tag ? forModule.filter((t) => t.skill_tags.includes(tag)) : [];
    const list = matching.length ? matching : forModule;
    // Rotate through the bank day by day so the same drill doesn't repeat every morning.
    const test = list.length ? list[(day + i) % list.length] : undefined;
    const band = bands[module];
    const objective = module === "listening" || module === "reading";
    let goal: string;
    let reason: string;
    let short: string;
    if (tag) {
      const info = tagInfo(tag);
      short = info.short;
      goal = objective ? `Improve ${info.name} Accuracy` : `Raise Your ${info.name} Band`;
      reason = `Fix ${info.name} mistakes from your last ${LABEL[module]} test (${Math.round(accuracy ?? 0)}% right)`;
    } else if (band != null) {
      short = shortFromTest(module, test);
      goal = `Lift Your ${LABEL[module]} Band`;
      reason =
        targetBand != null && band < targetBand
          ? `${LABEL[module]} is one of your lowest skills at Band ${band.toFixed(1)}, ${(targetBand - band).toFixed(1)} below your Band ${targetBand.toFixed(1)} target`
          : `${LABEL[module]} is one of your lowest skills at Band ${band.toFixed(1)}`;
    } else {
      short = shortFromTest(module, test);
      goal = `Set Your ${LABEL[module]} Baseline`;
      reason = `Your first ${LABEL[module]} practice, so your plan can target it`;
    }
    return {
      title: short,
      module,
      minutes: minutesFor(module, test),
      testId: test?.id,
      goal,
      focusReason: reason,
      taskCount: module === "speaking" ? 3 : module === "writing" ? 1 : Math.max(1, test?.questionCount ?? 5),
      skillTag: tag,
      kind: "test" as const,
    };
  });

  return testTasks;
}

function toJson(t: RoadmapTask) {
  return {
    title: t.title,
    short_title: t.title,
    goal: t.goal,
    focus_reason: t.focusReason,
    module: t.module,
    test_id: t.testId ?? null,
    task_count: t.taskCount ?? null,
    duration_min: t.minutes,
    minutes: t.minutes,
    skill_tag: t.skillTag ?? null,
    kind: t.kind ?? "test",
  };
}

/**
 * Generates today's personalised tasks and saves them to daily_roadmap (once per day).
 * Returns the saved plan, the plan already saved today, or the phone-only copy.
 */
export async function generatePersonalizedRoadmap(userId: string, inputs: Inputs, opts: { replace?: boolean } = {}): Promise<RoadmapTask[]> {
  const day = todayKey();
  const store = useRoadmapStore.getState();
  const cached = store.plans[`${userId}:${day}`];
  if (cached?.length && !opts.replace) return cached;
  const tasks = buildPersonalizedTasks(inputs);
  store.savePlan(userId, day, tasks);
  const sb = getSupabase();
  if (sb) {
    const [t1, t2, t3] = tasks.map(toJson);
    const { error } = await sb
      .from("daily_roadmap")
      .upsert({ user_id: userId, roadmap_date: day, task_1_json: t1 ?? {}, task_2_json: t2 ?? {}, task_3_json: t3 ?? {} }, { onConflict: "user_id,roadmap_date", ignoreDuplicates: !opts.replace });
    if (error) console.warn("[roadmap] saved on this phone only:", error.message);
    else console.log("[roadmap] saved today's personalised plan");
  }
  return tasks;
}

/**
 * Today's tasks for Home: the saved daily_roadmap row when there is one, otherwise a plan
 * generated from this student's data (only after the Quick Band Check, when there is data).
 */
export function useTodayRoadmap(
  userId: string | null,
  saved: RoadmapTask[],
  ready: boolean,
  inputs: Inputs,
  fallback: RoadmapTask[],
  /** daily_roadmap.completed_count: progress on today's plan saved from any device. */
  serverDone = 0,
): RoadmapTask[] {
  const day = todayKey();
  const key = `${userId}:${day}`;
  const local = useRoadmapStore((s) => (userId ? s.plans[key] : undefined));
  const stale = useRoadmapStore((s) => (userId ? Boolean(s.stale[key]) : false));
  const [generated, setGenerated] = useState<RoadmapTask[] | null>(null);
  const needs = Boolean(userId && ready && (stale || (saved.length === 0 && !local?.length)));

  useEffect(() => {
    if (!needs || !userId) return;
    // Today's plan was already started (maybe on another phone): keep it; the change applies tomorrow.
    if (stale && serverDone > 0) {
      useRoadmapStore.getState().clearStale(key);
      return;
    }
    let live = true;
    generatePersonalizedRoadmap(userId, inputs, { replace: stale })
      .then((t) => {
        if (stale) useRoadmapStore.getState().clearStale(key);
        if (live) setGenerated(t);
      })
      .catch((e) => console.warn("[roadmap] generate failed", e));
    return () => {
      live = false;
    };
    // inputs are read once when the plan is generated; the plan then stays fixed for the day
    // unless the student changes their target, daily goal or exam date (stale).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needs, userId, day, stale, serverDone]);

  // The phone's copy wins over the fetched row: it is the same plan, or a newer re-plan.
  if (local?.length) return local;
  if (saved.length) return saved;
  if (generated?.length) return generated;
  return fallback;
}
