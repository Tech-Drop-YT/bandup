// send-reminders: server push for Kilo's study reminders (development / Play Store builds only).
//
// The phone schedules reminders on its own (src/lib/reminders.ts) and tells us, through
// push_tokens.local_until, how far ahead it has them covered. This function only pushes when
// the phone isn't covering it:
//   - local_until has passed (Kilo said goodbye on the phone): one win-back a week, up to 90 days;
//   - local_until is empty (the phone never managed to schedule): the same daily chain as the app.
// Same copy as the app: ../_shared/reminderMessages.json.
//
// Run it every 30 minutes with pg_cron (see supabase/README.md). Each run sends to people whose
// reminder time fell in the last 30 minutes, in their own time zone.
//
// POST (Authorization: Bearer <REMINDERS_CRON_TOKEN>)  body: { dryRun?: boolean, now?: ISO string }
//   -> { checked, due, sent, failed, removedTokens, preview: [{ user, title, body }] }
// Deploy: npx supabase functions deploy send-reminders --no-verify-jwt

import bank from "../_shared/reminderMessages.json" with { type: "json" };
import { HttpError, json, readJson, requireEnv, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

type Message = { id: string; title: string; body: string };
type Category = "daily" | "drills" | "streak_risk" | "comeback_short" | "comeback_mid" | "comeback_long" | "comeback_last" | "goodbye" | "exam";
const MESSAGES = bank as unknown as Record<Category, Message[]>;

type TokenRow = {
  token: string;
  user_id: string;
  timezone: string | null;
  reminder_hour: number;
  reminder_minute: number;
  local_until: string | null;
  last_sent_at: string | null;
  recent_message_ids: string[] | null;
  created_at: string;
};
type UserRow = {
  id: string;
  full_name: string | null;
  streak_count: number | null;
  last_active_date: string | null;
  target_band: number | null;
  exam_date: string | null;
  timezone: string | null;
};
type Vars = { name?: string | null; band?: number | null; streak?: number | null; drills?: number | null; away?: number | null; exam_days?: number | null };

const WINDOW_MINUTES = 30;
const DAY = 86_400_000;

function value(key: string, v: Vars): string | null {
  if (key === "name") return v.name || null;
  if (key === "band") return v.band ? Number(v.band).toFixed(1) : null;
  const n = v[key as keyof Vars] as number | null | undefined;
  return n != null && n >= 2 ? String(Math.round(n)) : null;
}

function fill(m: Message, v: Vars): { title: string; body: string } | null {
  let missing = false;
  const f = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => value(k, v) ?? ((missing = true), ""));
  const out = { title: f(m.title), body: f(m.body) };
  return missing ? null : out;
}

function pick(category: Category, vars: Vars, recent: string[]): (Message & { title: string; body: string }) | null {
  const ok = (MESSAGES[category] ?? []).map((m) => ({ m, f: fill(m, vars) })).filter((x) => x.f != null);
  if (!ok.length) return null;
  const fresh = ok.filter((x) => !recent.includes(x.m.id));
  const pool = fresh.length ? fresh : ok;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return { id: chosen.m.id, ...chosen.f! };
}

function friendlyName(full: string | null): string | null {
  const first = (full ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first || first.includes("@") || first.length > 16) return null;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** Local date (YYYY-MM-DD) and minutes since midnight in a time zone. */
function localClock(now: Date, tz: string): { day: string; minutes: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  } catch {
    return localClock(now, "Asia/Karachi");
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / DAY);
}

function categoryForAway(away: number): Category {
  if (away <= 1) return "daily";
  if (away === 2) return "comeback_short";
  if (away <= 4) return "comeback_mid";
  if (away <= 7) return "comeback_long";
  if (away < 21) return "comeback_last";
  return "goodbye";
}

serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  if (auth !== `Bearer ${requireEnv("REMINDERS_CRON_TOKEN")}`) throw new HttpError(401, "unauthorized", "Wrong or missing REMINDERS_CRON_TOKEN.");
  const body = await readJson<{ dryRun?: boolean; now?: string }>(req).catch(() => ({}) as { dryRun?: boolean; now?: string });
  const now = body.now ? new Date(body.now) : new Date();
  const sb = adminClient();

  const rows: TokenRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from("push_tokens")
      .select("token,user_id,timezone,reminder_hour,reminder_minute,local_until,last_sent_at,recent_message_ids,created_at")
      .eq("enabled", true)
      .order("token")
      .range(from, from + 999);
    if (error) throw new HttpError(500, "db", error.message);
    rows.push(...((data ?? []) as TokenRow[]));
    if (!data || data.length < 1000) break;
  }

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const users = new Map<string, UserRow>();
  for (let i = 0; i < userIds.length; i += 200) {
    const { data, error } = await sb.from("users").select("id,full_name,streak_count,last_active_date,target_band,exam_date,timezone").in("id", userIds.slice(i, i + 200));
    if (error) throw new HttpError(500, "db", error.message);
    for (const u of (data ?? []) as UserRow[]) users.set(u.id, u);
  }

  type Out = { row: TokenRow; messageId: string; title: string; body: string; url: string };
  // Days away on which the phone's own chain speaks; the fallback uses the same rhythm.
  const CHAIN_DAYS = new Set([1, 2, 3, 5, 7, 10, 14, 21]);

  // 1) Which phones are due, and with which kind of message (decided per phone).
  type Due = { row: TokenRow; user: UserRow; category: Category; away: number; day: string };
  const due: Due[] = [];
  for (const row of rows) {
    const user = users.get(row.user_id);
    if (!user) continue;
    const tz = row.timezone ?? user.timezone ?? "Asia/Karachi";
    const clock = localClock(now, tz);
    const since = clock.minutes - (row.reminder_hour * 60 + row.reminder_minute);
    if (since < 0 || since >= WINDOW_MINUTES) continue;
    if (row.local_until && Date.parse(row.local_until) > now.getTime()) continue; // the phone has it covered
    if (user.last_active_date === clock.day) continue; // already studied today

    // The phone's goodbye counts as the last message, so the first win-back waits a week after it.
    const lastSent = Math.max(row.last_sent_at ? Date.parse(row.last_sent_at) : 0, row.local_until ? Date.parse(row.local_until) : 0);
    const sinceSent = now.getTime() - lastSent;
    const anchor = user.last_active_date ?? localClock(new Date(row.created_at), tz).day;
    const away = Math.max(1, daysBetween(anchor, clock.day));

    let category: Category | null = null;
    if (row.local_until || away > 21) {
      // After the phone's goodbye: a gentle win-back once a week, for up to 90 days.
      if (away <= 90 && sinceSent >= 7 * DAY - 60 * 60_000) category = "comeback_last";
    } else if (sinceSent >= 20 * 60 * 60_000 && CHAIN_DAYS.has(away)) {
      category = categoryForAway(away);
    }
    if (category) due.push({ row, user, category, away, day: clock.day });
  }

  // 2) Mistake Vault counts for daily nudges, a few at a time.
  const drillCounts = new Map<string, number>();
  const needCounts = [...new Set(due.filter((d) => d.category === "daily").map((d) => d.row.user_id))];
  for (let i = 0; i < needCounts.length; i += 20) {
    await Promise.all(
      needCounts.slice(i, i + 20).map(async (id) => {
        const { count, error } = await sb.from("mistake_vault").select("id", { count: "exact", head: true }).eq("user_id", id).eq("is_archived", false);
        if (error) throw new HttpError(500, "db", error.message);
        drillCounts.set(id, count ?? 0);
      }),
    );
  }

  // 3) Pick the words.
  const outgoing: Out[] = [];
  for (const d of due) {
    let category = d.category;
    let url = "/home";
    const drills = drillCounts.get(d.row.user_id) ?? 0;
    if (category === "daily" && drills >= 1 && Math.random() < 0.4) {
      category = "drills";
      url = "/drill";
    }
    const examDays = d.user.exam_date ? daysBetween(d.day, d.user.exam_date) : null;
    if (category === "daily" && examDays != null && examDays >= 2 && examDays <= 21 && Math.random() < 0.5) category = "exam";
    const m = pick(category, {
      name: friendlyName(d.user.full_name),
      band: d.user.target_band,
      streak: d.away <= 1 ? d.user.streak_count : 0,
      drills,
      away: d.away,
      exam_days: examDays,
    }, d.row.recent_message_ids ?? []);
    if (m) outgoing.push({ row: d.row, messageId: m.id, title: m.title, body: m.body, url });
  }

  const preview = outgoing.map((o) => ({ user: o.row.user_id, title: o.title, body: o.body }));
  if (body.dryRun) return json({ checked: rows.length, due: outgoing.length, sent: 0, failed: 0, removedTokens: 0, preview });

  let sent = 0;
  let failed = 0;
  const dead: string[] = [];
  const expoToken = Deno.env.get("EXPO_ACCESS_TOKEN");
  for (let i = 0; i < outgoing.length; i += 100) {
    const batch = outgoing.slice(i, i + 100);
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(expoToken ? { Authorization: `Bearer ${expoToken}` } : {}) },
      body: JSON.stringify(
        batch.map((o) => ({
          to: o.row.token,
          title: o.title,
          body: o.body,
          sound: "default",
          channelId: "default",
          priority: "high",
          data: { kind: "bandup-reminder", url: o.url, messageId: o.messageId },
        })),
      ),
    });
    if (!res.ok) {
      failed += batch.length;
      console.error("[send-reminders] Expo push API", res.status, await res.text().catch(() => ""));
      continue;
    }
    const tickets = ((await res.json().catch(() => ({}))) as { data?: { status: string; details?: { error?: string } }[] }).data ?? [];
    for (const [j, t] of tickets.entries()) {
      const o = batch[j];
      if (!o) continue;
      if (t.status === "ok") {
        sent++;
        const recent = [...(o.row.recent_message_ids ?? []), o.messageId].slice(-30);
        await sb.from("push_tokens").update({ last_sent_at: now.toISOString(), recent_message_ids: recent }).eq("token", o.row.token);
      } else if (t.details?.error === "DeviceNotRegistered") {
        dead.push(o.row.token);
      } else {
        failed++;
        console.warn("[send-reminders] push failed", t.details?.error ?? t.status);
      }
    }
  }
  if (dead.length) await sb.from("push_tokens").delete().in("token", dead);

  // A failed batch makes the run fail, so the cron history shows it.
  return json({ checked: rows.length, due: outgoing.length, sent, failed, removedTokens: dead.length, preview }, failed ? 502 : 200);
});
