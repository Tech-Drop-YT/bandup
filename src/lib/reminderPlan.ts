/**
 * Pure planning for Kilo's study reminders: which message goes out when. No React Native
 * imports, so it can be tested with `npx tsx scripts/reminders/preview.ts`.
 *
 * The copy lives in supabase/functions/_shared/reminderMessages.json, shared with the
 * send-reminders Edge Function so the app and the server speak with one voice.
 */
import bank from "../../supabase/functions/_shared/reminderMessages.json";

export type ReminderCategory =
  | "daily"
  | "drills"
  | "streak_risk"
  | "comeback_short"
  | "comeback_mid"
  | "comeback_long"
  | "comeback_last"
  | "goodbye"
  | "exam";

export type ReminderMessage = { id: string; title: string; body: string };

export type ReminderVars = {
  name?: string | null;
  band?: number | null;
  streak?: number | null;
  drills?: number | null;
  away?: number | null;
  exam_days?: number | null;
};

const MESSAGES = bank as unknown as Record<ReminderCategory, ReminderMessage[]>;

/** Counts read as plurals in the copy ("{streak}-day streak", "{drills} mistakes"), so they need 2+. */
function placeholderValue(key: string, v: ReminderVars): string | null {
  switch (key) {
    case "name":
      return v.name ? v.name : null;
    case "band":
      return v.band ? v.band.toFixed(1) : null;
    case "streak":
    case "drills":
    case "away":
    case "exam_days": {
      const n = v[key];
      return n != null && n >= 2 ? String(Math.round(n)) : null;
    }
    default:
      return null;
  }
}

/** Fills a message, or returns null when one of its placeholders has no value. */
export function fillMessage(m: ReminderMessage, vars: ReminderVars): { title: string; body: string } | null {
  let missing = false;
  const fill = (s: string) =>
    s.replace(/\{(\w+)\}/g, (_, key: string) => {
      const value = placeholderValue(key, vars);
      if (value == null) missing = true;
      return value ?? "";
    });
  const title = fill(m.title);
  const body = fill(m.body);
  return missing ? null : { title, body };
}

/** First name only, and never an email address or a long handle. */
export function friendlyName(fullName: string | null | undefined): string | null {
  const first = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first || first.includes("@") || first.length > 16) return null;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

export type PlanInput = {
  now: Date;
  /** Local time of the main daily reminder. */
  hour: number;
  minute: number;
  /** Last day with a finished lesson or test (YYYY-MM-DD, local), or null. */
  lastStudyDay: string | null;
  /** Streak as of lastStudyDay (public.users.streak_count). */
  streak: number;
  name?: string | null;
  targetBand?: number | null;
  /** YYYY-MM-DD */
  examDate?: string | null;
  /** Mistake Vault cards waiting for a Fix-it drill. */
  pendingDrills: number;
  /** Message ids sent recently: skipped so the same joke doesn't come twice. */
  recent: string[];
  /** Random source (0..1). Injected so previews and tests are repeatable. */
  random?: () => number;
};

export type PlannedReminder = {
  at: Date;
  category: ReminderCategory;
  messageId: string;
  title: string;
  body: string;
  /** Where a tap takes them. */
  url: "/home" | "/drill";
};

/**
 * Days after today that get a reminder if they never open the app again. Opening the app
 * re-plans everything, so someone who studies daily only ever gets the day 0/1 messages.
 * After the goodbye on day 21 Kilo goes quiet.
 */
const DAY_OFFSETS = [0, 1, 2, 3, 5, 7, 10, 14, 21];
const STREAK_SAVER = { hour: 21, minute: 30 };

export function localDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

function at(day: Date, hour: number, minute: number): Date {
  const out = new Date(day);
  out.setHours(hour, minute, 0, 0);
  return out;
}

function daysBetween(fromIso: string, to: Date): number {
  const [y, m, d] = fromIso.split("-").map(Number);
  const from = new Date(y, (m ?? 1) - 1, d ?? 1);
  const start = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((start.getTime() - from.getTime()) / 86_400_000);
}

function categoryForAway(away: number): ReminderCategory {
  if (away <= 1) return "daily";
  if (away === 2) return "comeback_short";
  if (away <= 4) return "comeback_mid";
  if (away <= 7) return "comeback_long";
  if (away < 21) return "comeback_last";
  return "goodbye";
}

export function planReminders(input: PlanInput): PlannedReminder[] {
  const rand = input.random ?? Math.random;
  const today = localDay(input.now);
  const studiedToday = input.lastStudyDay === today;
  const yesterday = localDay(addDays(input.now, -1));
  const streakAlive = studiedToday || input.lastStudyDay === yesterday;
  const used = new Set(input.recent);
  const plan: PlannedReminder[] = [];
  const soonest = input.now.getTime() + 2 * 60_000;

  const pick = (category: ReminderCategory, vars: ReminderVars): { id: string; title: string; body: string } | null => {
    const filled = (MESSAGES[category] ?? [])
      .map((m) => ({ id: m.id, filled: fillMessage(m, vars) }))
      .filter((m): m is { id: string; filled: { title: string; body: string } } => m.filled != null);
    if (!filled.length) return null;
    const fresh = filled.filter((m) => !used.has(m.id));
    const pool = fresh.length ? fresh : filled;
    const chosen = pool[Math.floor(rand() * pool.length) % pool.length];
    used.add(chosen.id);
    return { id: chosen.id, ...chosen.filled };
  };

  const push = (when: Date, category: ReminderCategory, vars: ReminderVars, url: PlannedReminder["url"]) => {
    if (when.getTime() < soonest) return false;
    const m = pick(category, vars);
    if (!m) return false;
    plan.push({ at: when, category, messageId: m.id, title: m.title, body: m.body, url });
    return true;
  };

  for (const offset of DAY_OFFSETS) {
    const day = addDays(input.now, offset);
    const away = offset; // the app was open today
    if (offset === 0 && studiedToday) continue;

    // A few minutes of drift so it never lands at exactly :00 like a robot.
    const main = at(day, input.hour, input.minute + Math.floor(rand() * 9));
    let category = categoryForAway(away);
    const examDays = input.examDate ? -daysBetween(input.examDate, day) : null;
    let url: PlannedReminder["url"] = "/home";
    if (category === "daily") {
      if (input.pendingDrills >= 1 && rand() < 0.4) {
        category = "drills";
        url = "/drill";
      } else if (examDays != null && examDays >= 2 && examDays <= 21 && rand() < 0.5) {
        category = "exam";
      }
    }
    const vars: ReminderVars = {
      name: input.name,
      band: input.targetBand,
      drills: input.pendingDrills,
      away,
      exam_days: examDays,
      streak: streakAlive ? input.streak : 0,
    };
    push(main, category, vars, url);
    if (category === "goodbye") break;

    // Streak saver: the evening the streak would end.
    const streakEndsTonight = (offset === 0 && !studiedToday && input.lastStudyDay === yesterday) || (offset === 1 && studiedToday);
    if (streakEndsTonight && input.streak >= 1 && input.hour < STREAK_SAVER.hour) {
      push(at(day, STREAK_SAVER.hour, STREAK_SAVER.minute), "streak_risk", vars, "/home");
    }
  }
  return plan;
}
