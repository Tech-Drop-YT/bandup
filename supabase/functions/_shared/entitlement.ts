import type { User } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";
import { adminClient, isAnonymous } from "./supabase.ts";

/**
 * Plan state lives in public.users (plan_status / plan_expires_at), written only by the
 * revenuecat-webhook function and by refreshPlanFromRevenueCat() below.
 *
 * Secrets:
 *   REVENUECAT_SECRET_API_KEY   RevenueCat secret API key (sk_...). Optional but recommended:
 *                               lets a just-purchased user through before the webhook lands.
 *   REVENUECAT_ENTITLEMENT_ID   Entitlement identifier in RevenueCat (default "pro").
 */

export type PlanStatus = "trial" | "pro" | "expired";

/** Full 3-part Speaking mocks per billing period. GUESS: trial allowance is 3. */
export const SPEAKING_CREDITS: Record<PlanStatus, number> = { pro: 20, trial: 3, expired: 0 };

type RcEntitlement = {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier: string;
  purchase_date: string;
};
type RcSubscription = {
  period_type?: "trial" | "intro" | "normal" | "prepaid";
  expires_date: string | null;
  purchase_date: string;
  unsubscribe_detected_at?: string | null;
};
type RcSubscriber = {
  entitlements?: Record<string, RcEntitlement>;
  subscriptions?: Record<string, RcSubscription>;
};

export type PlanSnapshot = {
  plan_status: PlanStatus;
  plan_expires_at: string | null;
  plan_product_id: string | null;
  plan_will_renew: boolean | null;
  plan_period_started_at: string | null;
};

function entitlementIds(): string[] {
  const primary = Deno.env.get("REVENUECAT_ENTITLEMENT_ID") || "pro";
  return [...new Set([primary, "pro", "trial"])];
}

function isLive(ent: RcEntitlement, now: number): boolean {
  if (!ent.expires_date) return true;
  if (Date.parse(ent.expires_date) > now) return true;
  return Boolean(ent.grace_period_expires_date && Date.parse(ent.grace_period_expires_date) > now);
}

/** Turns a RevenueCat subscriber into the columns we keep on public.users. */
export function snapshotFromSubscriber(sub: RcSubscriber, now = Date.now()): PlanSnapshot {
  for (const id of entitlementIds()) {
    const ent = sub.entitlements?.[id];
    if (!ent || !isLive(ent, now)) continue;
    // Play product ids look like "bandup_pro:quarterly"; RevenueCat keys subscriptions by either form.
    const s = sub.subscriptions?.[ent.product_identifier] ?? sub.subscriptions?.[ent.product_identifier.split(":")[0]];
    const trial = s?.period_type === "trial" || id === "trial";
    const expires = ent.grace_period_expires_date && ent.expires_date && Date.parse(ent.grace_period_expires_date) > Date.parse(ent.expires_date)
      ? ent.grace_period_expires_date
      : ent.expires_date;
    return {
      plan_status: trial ? "trial" : "pro",
      plan_expires_at: expires,
      plan_product_id: ent.product_identifier,
      plan_will_renew: s ? !s.unsubscribe_detected_at : null,
      plan_period_started_at: s?.purchase_date ?? ent.purchase_date,
    };
  }
  return { plan_status: "expired", plan_expires_at: null, plan_product_id: null, plan_will_renew: null, plan_period_started_at: null };
}

export async function fetchSubscriber(appUserId: string): Promise<RcSubscriber | null> {
  const key = Deno.env.get("REVENUECAT_SECRET_API_KEY");
  if (!key) return null;
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`, {
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  });
  if (!res.ok) {
    console.error(`[revenuecat] ${res.status} ${(await res.text()).slice(0, 300)}`);
    throw new HttpError(502, "billing_unreachable", "Couldn't check your subscription. Please try again.");
  }
  const data = await res.json();
  return (data?.subscriber ?? null) as RcSubscriber | null;
}

/**
 * Writes a snapshot to public.users. Speaking credits refill whenever a new billing
 * period (or a new trial) starts, and drop to 0 when the plan ends.
 */
export async function applySnapshot(userId: string, snap: PlanSnapshot): Promise<void> {
  const db = adminClient();
  const { data: current } = await db
    .from("users")
    .select("plan_status, plan_period_started_at, speaking_credits")
    .eq("id", userId)
    .maybeSingle();
  const update: Record<string, unknown> = { ...snap, plan_updated_at: new Date().toISOString() };
  const newPeriod = snap.plan_period_started_at !== (current?.plan_period_started_at ?? null) || snap.plan_status !== current?.plan_status;
  if (snap.plan_status === "expired") update.speaking_credits = 0;
  else if (newPeriod) update.speaking_credits = SPEAKING_CREDITS[snap.plan_status];
  const { error } = await db.from("users").update(update).eq("id", userId);
  if (error) throw new Error(`could not save plan for ${userId}: ${error.message}`);
}

export async function refreshPlanFromRevenueCat(userId: string): Promise<PlanSnapshot | null> {
  const sub = await fetchSubscriber(userId);
  if (!sub) return null;
  const snap = snapshotFromSubscriber(sub);
  await applySnapshot(userId, snap);
  return snap;
}

type PlanRow = { plan_status: PlanStatus; plan_expires_at: string | null; speaking_credits: number };

function rowIsActive(row: PlanRow | null): boolean {
  if (!row) return false;
  if (row.plan_status !== "trial" && row.plan_status !== "pro") return false;
  return !row.plan_expires_at || Date.parse(row.plan_expires_at) > Date.now();
}

/**
 * Throws 402 unless the user has a live trial or Pro plan. Checks the database first,
 * then asks RevenueCat directly so a purchase made seconds ago isn't blocked by webhook lag.
 */
export async function requireActivePlan(user: User): Promise<PlanRow> {
  if (isAnonymous(user)) throw new HttpError(402, "plan_required", "Create an account and start your free trial to use this.");
  const db = adminClient();
  const load = async () =>
    (await db.from("users").select("plan_status, plan_expires_at, speaking_credits").eq("id", user.id).maybeSingle<PlanRow>()).data;
  let row = await load();
  if (rowIsActive(row)) return row!;
  try {
    if (await refreshPlanFromRevenueCat(user.id)) row = await load();
  } catch (err) {
    console.warn("[entitlement] live refresh failed", err);
  }
  if (rowIsActive(row)) return row!;
  throw new HttpError(402, "plan_required", "Start your 3-day free trial or BandUp Pro to use this.");
}

/**
 * The Quick Band Check is the only thing usable before the paywall. To stop it being used
 * as free unlimited grading, each account gets a few diagnostic scorings per module per day.
 */
export async function requireDiagnosticAllowance(userId: string, module: "writing" | "speaking", perDay = 3): Promise<void> {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error } = await adminClient()
    .from("user_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("module", module)
    .eq("mode", "diagnostic")
    .gte("created_at", since);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= perDay) {
    throw new HttpError(429, "diagnostic_limit", "You've used today's Quick Band Check scorings. Start your free trial for unlimited practice.");
  }
}
