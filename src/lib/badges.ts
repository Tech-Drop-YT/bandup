/**
 * Milestone badges. Each badge is a pure check on the student's own numbers, so it can be
 * worked out on any screen. Earned badges are remembered per account on the phone
 * (useBadgeStore) with the day they were earned, so a streak badge stays earned after a
 * streak breaks, and Home celebrates each new one once.
 */
import { MODULES, latestBands, overallFrom, type Attempt } from "@/lib/dashboard";
import { badgeTones } from "@/theme/tokens";

export type BadgeStats = {
  attempts: Attempt[];
  mocks: { overall_band: number }[];
  streak: number;
  diagnosticDone: boolean;
  rulesMastered: number;
  target: number;
};

export type BadgeTone = keyof typeof badgeTones;

export type Badge = {
  id: string;
  title: string;
  /** How to earn it, shown while locked. */
  how: string;
  /** What Kilo says when it's earned. */
  cheer: string;
  /** Short text on the medal (a number or a symbol). */
  glyph: string;
  tone: BadgeTone;
  /** Progress toward the badge: [value, goal]. Earned when value >= goal. */
  progress: (s: BadgeStats) => [number, number];
};

const bestBand = (s: BadgeStats) => Math.max(0, ...s.attempts.map((a) => a.overall_band), ...s.mocks.map((m) => m.overall_band));
/** Practice tests only: the Quick Band Check and mock sections don't count. */
const practice = (s: BadgeStats) => s.attempts.filter((a) => a.mode !== "diagnostic" && a.mode !== "mock_exam");
const triedModules = (s: BadgeStats) => MODULES.filter((m) => practice(s).some((a) => a.module === m)).length;
/** Overall band from the latest score in each skill; 0 until all four have a score. */
const overallNow = (s: BadgeStats) => {
  const bands = latestBands(s.attempts);
  return MODULES.every((m) => bands[m] != null) ? (overallFrom(bands) ?? 0) : 0;
};

export const BADGES: Badge[] = [
  {
    id: "band-check",
    title: "First Step",
    how: "Finish the Quick Band Check",
    cheer: "You know your starting band. That's where every plan begins!",
    glyph: "1",
    tone: "blue",
    progress: (s) => [s.diagnosticDone ? 1 : 0, 1],
  },
  {
    id: "all-four",
    title: "All-Rounder",
    how: "Try a practice test in every skill",
    cheer: "Listening, Reading, Writing and Speaking. You've tried them all!",
    glyph: "4",
    tone: "violet",
    progress: (s) => [triedModules(s), 4],
  },
  {
    id: "streak-3",
    title: "Warming Up",
    how: "Practise 3 days in a row",
    cheer: "Three days in a row. A habit is starting!",
    glyph: "3",
    tone: "orange",
    progress: (s) => [Math.min(s.streak, 3), 3],
  },
  {
    id: "streak-7",
    title: "Week Streak",
    how: "Practise 7 days in a row",
    cheer: "A full week without missing a day. That's how bands go up!",
    glyph: "7",
    tone: "orange",
    progress: (s) => [Math.min(s.streak, 7), 7],
  },
  {
    id: "streak-30",
    title: "Unstoppable",
    how: "Practise 30 days in a row",
    cheer: "Thirty days straight. Honestly, I'm impressed.",
    glyph: "30",
    tone: "red",
    progress: (s) => [Math.min(s.streak, 30), 30],
  },
  {
    id: "tests-10",
    title: "Ten Down",
    how: "Finish 10 practice tests",
    cheer: "Ten tests done. Practice like this is what moves your band.",
    glyph: "10",
    tone: "green",
    progress: (s) => [Math.min(practice(s).length, 10), 10],
  },
  {
    id: "rule-fixed",
    title: "Rule Fixer",
    how: "Master a rule in a Fix-it lesson",
    cheer: "You turned a mistake into a rule you know. That one won't cost you marks again.",
    glyph: "✓",
    tone: "green",
    progress: (s) => [Math.min(s.rulesMastered, 1), 1],
  },
  {
    id: "full-mock",
    title: "Exam Ready",
    how: "Finish a full timed mock exam",
    cheer: "A full mock, all four skills. Test day will feel familiar now.",
    glyph: "M",
    tone: "blue",
    progress: (s) => [Math.min(s.mocks.length, 1), 1],
  },
  {
    id: "band-6-5",
    title: "Band 6.5",
    how: "Score Band 6.5 in any test",
    cheer: "Your first Band 6.5! Keep that going.",
    glyph: "6.5",
    tone: "gold",
    progress: (s) => [Math.min(bestBand(s), 6.5), 6.5],
  },
  {
    id: "band-7",
    title: "Band 7",
    how: "Score Band 7 in any test",
    cheer: "Band 7! That's a big one. I knew you could do it.",
    glyph: "7.0",
    tone: "gold",
    progress: (s) => [Math.min(bestBand(s), 7), 7],
  },
  {
    id: "target",
    title: "On Target",
    how: "Reach your target band overall",
    cheer: "Your overall band hit your target. Now let's make it stick.",
    glyph: "★",
    tone: "gold",
    progress: (s) => [Math.min(overallNow(s), s.target), s.target],
  },
];

export function isEarned(b: Badge, s: BadgeStats): boolean {
  const [v, goal] = b.progress(s);
  return goal > 0 && v >= goal;
}

/** "3 of 7 days" style text for a locked badge. */
export function progressText(b: Badge, s: BadgeStats): string {
  const [v, goal] = b.progress(s);
  if (b.id.startsWith("streak")) return `${v} of ${goal} days`;
  if (b.id === "all-four") return `${v} of 4 skills`;
  if (b.id === "tests-10") return `${v} of 10 tests`;
  if (b.id.startsWith("band") && b.id !== "band-check") return v > 0 ? `Best so far: ${v.toFixed(1)}` : "No score yet";
  if (b.id === "target") return v > 0 ? `${v.toFixed(1)} of ${goal.toFixed(1)}` : "Needs a score in all 4 skills";
  return "Not yet";
}
