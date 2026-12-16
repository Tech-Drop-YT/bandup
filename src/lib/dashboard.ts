/**
 * Data for the main tabs, read from Supabase (RLS limits every query to the signed-in user).
 * Every loader is safe to call without Supabase (Expo Go without .env, web export): it then
 * returns empty data and the screens fall back to the diagnostic result and sample content.
 */
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { overallBand } from "@/lib/scoring";
import { useAuthStore } from "@/store/useAuthStore";

export type Module = "listening" | "reading" | "writing" | "speaking";
export const MODULES: Module[] = ["listening", "reading", "writing", "speaking"];

export type Attempt = { module: Module; overall_band: number; created_at: string; mode: string };
export type Weakness = { module: Module; skill_tag: string; accuracy_percent: number };
export type PracticeTest = {
  id: string;
  module: Module;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  test_type: "academic" | "general" | "both";
  questionCount: number;
  skill_tags: string[];
};
export type RoadmapTask = {
  /** Short 2-3 word label shown beside the path node (short_title). */
  title: string;
  module: Module;
  minutes: number;
  testId?: string;
  /** Popover heading: the improvement goal, e.g. "Improve T/F/Not Given Accuracy". */
  goal?: string;
  /** One personalised line: what this fixes for this student. */
  focusReason?: string;
  taskCount?: number;
  skillTag?: string;
  /**
   * "drill" = a Fix-it lesson on skillTag (no test); "mock" = the full timed mock exam;
   * "review" = the Mistake Vault (light review near the exam); default "test".
   */
  kind?: "test" | "drill" | "mock" | "review";
};

type DashboardData = {
  attempts: Attempt[];
  weaknesses: Weakness[];
  tests: PracticeTest[];
  roadmap: RoadmapTask[];
  /** How many of today's roadmap tasks are done (daily_roadmap.completed_count). */
  roadmapDone: number;
  vaultCount: number;
  /** Full mock exams (user_attempts module 'mock'), oldest first. */
  mocks: { overall_band: number; created_at: string }[];
};

const EMPTY: DashboardData = { attempts: [], weaknesses: [], tests: [], roadmap: [], roadmapDone: 0, vaultCount: 0, mocks: [] };

function localDate(d = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function asModule(v: unknown): Module {
  return MODULES.includes(v as Module) ? (v as Module) : "reading";
}

function toTask(raw: unknown): RoadmapTask | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = (r.short_title ?? r.title ?? r.name ?? r.label) as string | undefined;
  if (!title) return null;
  const minutes = Number(r.duration_min ?? r.minutes ?? r.duration_minutes ?? r.duration ?? 5);
  const testId = (r.test_id ?? r.testId) as string | undefined;
  const count = Number(r.task_count);
  return {
    title: String(r.short_title ?? title),
    module: asModule(r.module ?? r.skill),
    minutes: Number.isFinite(minutes) ? minutes : 5,
    testId: testId || undefined,
    goal: (r.goal as string) || undefined,
    focusReason: (r.focus_reason as string) || undefined,
    taskCount: Number.isFinite(count) && count > 0 ? count : undefined,
    skillTag: (r.skill_tag as string) || undefined,
    kind: r.kind === "drill" || r.kind === "mock" || r.kind === "review" ? r.kind : "test",
  };
}

async function loadDashboard(userId: string): Promise<DashboardData> {
  const sb = getSupabase();
  if (!sb) return EMPTY;
  const [attempts, weaknesses, tests, roadmap, vault, mocks] = await Promise.all([
    sb
      .from("user_attempts")
      .select("module, overall_band, created_at, mode")
      .eq("user_id", userId)
      .eq("is_valid_attempt", true)
      .gt("overall_band", 0)
      // Full Mock rows (module 'mock') hold a combined band, not a skill band.
      .in("module", MODULES)
      .order("created_at", { ascending: true })
      .limit(1000),
    sb
      .from("weakness_tracker")
      .select("module, skill_tag, accuracy_percent, total_attempts")
      .eq("user_id", userId)
      .gt("total_attempts", 0)
      .order("accuracy_percent", { ascending: true })
      .limit(8),
    sb
      .from("tests_bank")
      .select("id, module, title, difficulty, test_type, questions_json, skill_tags")
      .order("sort_order", { ascending: true })
      .limit(200),
    sb.from("daily_roadmap").select("task_1_json, task_2_json, task_3_json, completed_count").eq("user_id", userId).eq("roadmap_date", localDate()).maybeSingle(),
    sb.from("mistake_vault").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_archived", false),
    sb.from("user_attempts").select("overall_band, created_at").eq("user_id", userId).eq("module", "mock").eq("is_valid_attempt", true).gt("overall_band", 0).order("created_at", { ascending: false }).limit(100),
  ]);
  for (const r of [attempts, weaknesses, tests, roadmap, vault, mocks]) if (r.error) console.warn("[dashboard]", r.error.message);

  return {
    attempts: (attempts.data ?? []).map((a) => ({ ...a, module: asModule(a.module), overall_band: Number(a.overall_band) })),
    weaknesses: (weaknesses.data ?? []).map((w) => ({ module: asModule(w.module), skill_tag: w.skill_tag, accuracy_percent: Number(w.accuracy_percent) })),
    tests: (tests.data ?? []).map((t) => ({
      id: t.id,
      module: asModule(t.module),
      title: t.title,
      difficulty: (["easy", "medium", "hard"].includes(t.difficulty) ? t.difficulty : "medium") as PracticeTest["difficulty"],
      test_type: (["academic", "general", "both"].includes(t.test_type) ? t.test_type : "academic") as PracticeTest["test_type"],
      questionCount: Array.isArray(t.questions_json) ? t.questions_json.length : 0,
      skill_tags: t.skill_tags ?? [],
    })),
    roadmap: roadmap.data
      ? [roadmap.data.task_1_json, roadmap.data.task_2_json, roadmap.data.task_3_json].map(toTask).filter((t): t is RoadmapTask => t != null)
      : [],
    roadmapDone: Number(roadmap.data?.completed_count ?? 0),
    vaultCount: vault.count ?? 0,
    // Fetched newest first so the limit keeps the latest; stored oldest first.
    mocks: (mocks.data ?? []).map((m) => ({ overall_band: Number(m.overall_band), created_at: m.created_at })).reverse(),
  };
}

/** Loads everything the tabs need once per mount; `reload()` refreshes (pull to refresh). */
export function useDashboard() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setData(await loadDashboard(userId));
    } catch (e) {
      console.warn("[dashboard] load failed", e);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...data, loading, reload };
}

/** Latest band per module (from attempts), or null when that module has none yet. */
export function latestBands(attempts: Attempt[], until?: number): Record<Module, number | null> {
  const out: Record<Module, number | null> = { listening: null, reading: null, writing: null, speaking: null };
  for (const a of attempts) {
    if (until != null && new Date(a.created_at).getTime() > until) break;
    out[a.module] = a.overall_band;
  }
  return out;
}

/** Overall band from whatever modules have a score (official IELTS rounding). */
export function overallFrom(bands: Record<Module, number | null>): number | null {
  const vals = MODULES.map((m) => bands[m]).filter((v): v is number => v != null);
  return vals.length ? overallBand(vals) : null;
}

export type TrendRange = "7d" | "30d" | "all";
export type TrendPoint = { label: string; band: number | null; hasAttempt: boolean; isToday: boolean };

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Seven points: the estimated overall band at the end of each bucket. */
export function bandTrend(attempts: Attempt[], range: TrendRange, now = new Date()): TrendPoint[] {
  const day = 24 * 60 * 60 * 1000;
  const today = new Date(now);
  today.setHours(23, 59, 59, 999);
  if (range === "7d") {
    // This calendar week, Mon to Sun. Days after today have no band yet.
    const mondayOffset = (today.getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => {
      const dayEnd = today.getTime() + (i - mondayOffset) * day;
      const d = new Date(dayEnd);
      const future = i > mondayOffset;
      const hasAttempt = attempts.some((a) => {
        const t = new Date(a.created_at).getTime();
        return t > dayEnd - day && t <= dayEnd;
      });
      return { label: WEEKDAY[d.getDay()], band: future ? null : overallFrom(latestBands(attempts, dayEnd)), hasAttempt, isToday: i === mondayOffset };
    });
  }
  const end = today;
  const first = attempts.length ? new Date(attempts[0].created_at).getTime() : end.getTime() - 6 * day;
  const span = range === "30d" ? 30 * day : Math.max(7 * day, end.getTime() - first + day);
  const step = span / 7;
  const points: TrendPoint[] = [];
  for (let i = 0; i < 7; i++) {
    const bucketEnd = end.getTime() - (6 - i) * step;
    const bucketStart = bucketEnd - step;
    const d = new Date(bucketEnd);
    const hasAttempt = attempts.some((a) => {
      const t = new Date(a.created_at).getTime();
      return t > bucketStart && t <= bucketEnd;
    });
    points.push({ label: `${d.getDate()} ${MONTH[d.getMonth()]}`, band: overallFrom(latestBands(attempts, bucketEnd)), hasAttempt, isToday: i === 6 });
  }
  return points;
}

/** "matching_headings" -> "Matching Headings". */
export function humanizeTag(tag: string): string {
  return tag
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
