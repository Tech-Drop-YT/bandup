/**
 * Kilo's weekly report: the last 7 days against the 7 before, from the student's own attempts.
 * What improved, what slipped, and one focus for next week.
 */
import { MODULES, humanizeTag, latestBands, type Attempt, type Module, type Weakness } from "@/lib/dashboard";
import type { Mood } from "@/components/cast/cast";
import { MOCK_DAYS } from "@/lib/personalize";

export const MODULE_NAME: Record<Module, string> = {
  listening: "Listening",
  reading: "Reading",
  writing: "Writing",
  speaking: "Speaking",
};

export type SkillWeek = {
  module: Module;
  now: number | null;
  before: number | null;
  tests: number;
};

export type WeeklyReport = {
  /** e.g. "10 – 16 Dec" */
  range: string;
  /** Oldest first: one entry per day of the last 7, true when the student practised. */
  days: { label: string; name: string; active: boolean; isToday: boolean }[];
  activeDays: number;
  tests: number;
  testsBefore: number;
  mocks: number;
  skills: SkillWeek[];
  improved: string[];
  slipped: string[];
  focus: {
    title: string;
    why: string;
    module?: Module;
    tag?: string;
    action: "drill" | "test" | "mock" | "review" | "start";
  };
  headline: string;
  mood: Mood;
};

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAY_NAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Local midnight `offset` days from `d` (calendar days, so DST changes don't shift it). */
function dayStart(d: Date, offset = 0): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime();
}

/** The saved streak only counts if the student practised today or yesterday. */
export function liveStreak(count: number, lastActive: string | null | undefined, now = new Date()): number {
  if (!count || !lastActive) return 0;
  const [y, m, d] = lastActive.slice(0, 10).split("-").map(Number);
  const last = new Date(y, (m ?? 1) - 1, d ?? 1).getTime();
  return last >= dayStart(now, -1) ? count : 0;
}

function avg(list: number[]): number | null {
  if (!list.length) return null;
  return Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 2) / 2;
}

export function buildWeeklyReport(input: {
  attempts: Attempt[];
  mocks: { overall_band: number; created_at: string }[];
  weaknesses: Weakness[];
  daysLeft: number | null;
  target: number;
  now?: Date;
}): WeeklyReport {
  const now = input.now ?? new Date();
  const today = dayStart(now);
  const weekStart = dayStart(now, -6);
  const prevStart = dayStart(now, -13);
  const at = (a: { created_at: string }) => new Date(a.created_at).getTime();
  const real = input.attempts.filter((a) => a.mode !== "diagnostic");
  const thisWeek = real.filter((a) => at(a) >= weekStart);
  const lastWeek = real.filter((a) => at(a) >= prevStart && at(a) < weekStart);
  const mocks = input.mocks.filter((m) => at(m) >= weekStart).length;

  const days = Array.from({ length: 7 }, (_, i) => {
    const start = dayStart(now, i - 6);
    const end = dayStart(now, i - 5);
    const d = new Date(start);
    const active = [...thisWeek, ...input.mocks].some((a) => at(a) >= start && at(a) < end);
    return { label: WEEKDAY[d.getDay()], name: WEEKDAY_NAME[d.getDay()], active, isToday: start === today };
  });
  const activeDays = days.filter((d) => d.active).length;

  // Before this week: the average of last week's tests, else the latest band from earlier on.
  const earlier = latestBands(real.filter((a) => at(a) < weekStart));
  const skills: SkillWeek[] = MODULES.map((m) => {
    const mine = thisWeek.filter((a) => a.module === m).map((a) => a.overall_band);
    const prev = lastWeek.filter((a) => a.module === m).map((a) => a.overall_band);
    return {
      module: m,
      now: avg(mine),
      before: avg(prev) ?? earlier[m],
      tests: mine.length,
    };
  });

  const improved: string[] = [];
  const slipped: string[] = [];
  for (const s of skills) {
    if (s.now == null || s.before == null) continue;
    const d = s.now - s.before;
    if (d >= 0.5) improved.push(`${MODULE_NAME[s.module]} up from ${s.before.toFixed(1)} to ${s.now.toFixed(1)}`);
    else if (d <= -0.5) slipped.push(`${MODULE_NAME[s.module]} down from ${s.before.toFixed(1)} to ${s.now.toFixed(1)}`);
  }
  if (thisWeek.length > lastWeek.length && lastWeek.length > 0) improved.push(`${thisWeek.length} tests, up from ${lastWeek.length} last week`);
  if (thisWeek.length < lastWeek.length) slipped.push(`${thisWeek.length} ${thisWeek.length === 1 ? "test" : "tests"}, down from ${lastWeek.length} last week`);
  const untried = skills.filter((s) => s.tests === 0 && thisWeek.length > 0).map((s) => MODULE_NAME[s.module]);
  if (untried.length && untried.length < 4) slipped.push(`No ${untried.join(" or ")} practice this week`);

  // Next week's focus: exam run-up first, then the weakest skill tag, then the lowest skill.
  const weakest = [...input.weaknesses].sort((a, b) => a.accuracy_percent - b.accuracy_percent).find((w) => w.accuracy_percent < 90);
  const current = latestBands(real);
  const lowest = MODULES.filter((m) => current[m] != null).sort((a, b) => (current[a] ?? 9) - (current[b] ?? 9))[0];
  let focus: WeeklyReport["focus"];
  const nextMock = input.daysLeft != null ? MOCK_DAYS.find((d) => d <= input.daysLeft!) : undefined;
  if (input.daysLeft != null && input.daysLeft >= 0 && input.daysLeft <= 1) {
    focus = {
      title: input.daysLeft === 0 ? "Exam day" : "Light review, then rest",
      why:
        input.daysLeft === 0
          ? "Your exam is today. Just a quick look at your saved mistakes to warm up, nothing new. You've got this."
          : "Your exam is tomorrow. A short look at the mistakes you've fixed, nothing timed, then an early night.",
      action: "review",
    };
  } else if (input.daysLeft != null && input.daysLeft >= 2 && input.daysLeft <= 14) {
    focus = {
      title: nextMock != null ? "Full timed mocks" : "Exam-style practice",
      why:
        nextMock != null
          ? `Your exam is in ${input.daysLeft} days. Your plan has full mocks on the days when ${MOCK_DAYS.filter((d) => d <= input.daysLeft!).join(", ")} days are left. Real timing makes test day feel familiar.`
          : `Your exam is in ${input.daysLeft} days. Keep sessions short and exam-style, and save your energy for the day.`,
      module: nextMock == null ? weakest?.module : undefined,
      tag: nextMock == null ? weakest?.skill_tag : undefined,
      action: nextMock != null ? "mock" : weakest ? "drill" : "review",
    };
  } else if (input.daysLeft != null && input.daysLeft > 14 && input.daysLeft <= 21) {
    focus = {
      title: "Get exam-ready",
      why: "Your final two weeks start next week. Your plan will add full timed mocks, so finish fixing weak spots now.",
      module: weakest?.module,
      tag: weakest?.skill_tag,
      action: weakest ? "drill" : "mock",
    };
  } else if (weakest) {
    focus = {
      title: humanizeTag(weakest.skill_tag),
      why: `It's your weakest spot at ${Math.round(weakest.accuracy_percent)}% right in ${MODULE_NAME[weakest.module]}. Fixing it is the quickest band gain you have.`,
      module: weakest.module,
      tag: weakest.skill_tag,
      action: "drill",
    };
  } else if (lowest) {
    const gap = input.target - (current[lowest] ?? 0);
    focus = {
      title: `${MODULE_NAME[lowest]} practice`,
      why:
        gap > 0
          ? `${MODULE_NAME[lowest]} is your lowest skill at Band ${current[lowest]!.toFixed(1)}, ${gap.toFixed(1)} below your target.`
          : `${MODULE_NAME[lowest]} is your lowest skill. Keep it moving.`,
      module: lowest,
      action: "test",
    };
  } else {
    focus = {
      title: "Your first practice tests",
      why: "Try one test in each skill so I can see where your marks are going.",
      action: "start",
    };
  }

  let headline: string;
  let mood: Mood;
  if (thisWeek.length === 0 && mocks === 0) {
    headline = lastWeek.length
      ? "Quiet week! Your streak and your band both need you back. Ten minutes tomorrow is enough to restart."
      : "No practice this week yet. Let's change that: start with one short test.";
    mood = "sad";
  } else if (thisWeek.length === 0) {
    headline = `You sat ${mocks === 1 ? "a full mock" : `${mocks} full mocks`} this week. That's the best practice there is before the exam.`;
    mood = "cheer";
  } else if (improved.length && !slipped.length) {
    headline = `Great week! You practised on ${activeDays} ${activeDays === 1 ? "day" : "days"} and it shows.`;
    mood = "cheer";
  } else if (improved.length) {
    headline = `Good week. ${activeDays} active ${activeDays === 1 ? "day" : "days"}, some wins and a couple of things to watch.`;
    mood = "happy";
  } else if (slipped.length) {
    headline = "A tougher week. That's normal: here's exactly what to work on next.";
    mood = "think";
  } else {
    headline = `Steady week: ${thisWeek.length} ${thisWeek.length === 1 ? "test" : "tests"} on ${activeDays} ${activeDays === 1 ? "day" : "days"}. Keep it going.`;
    mood = "happy";
  }

  const fmt = (t: number) =>
    new Date(t).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
    });
  return {
    range: `${fmt(weekStart)} – ${fmt(today)}`,
    days,
    activeDays,
    tests: thisWeek.length,
    testsBefore: lastWeek.length,
    mocks,
    skills,
    improved,
    slipped,
    focus,
    headline,
    mood,
  };
}
