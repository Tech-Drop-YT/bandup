// revenuecat-webhook: keeps public.users.plan_status in sync with RevenueCat (Google Play).
//
// RevenueCat -> Project settings -> Integrations -> Webhooks:
//   URL:                  https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook
//   Authorization header: the exact value of the REVENUECAT_WEBHOOK_AUTH secret
// Deploy with --no-verify-jwt (RevenueCat doesn't send a Supabase JWT; the header above is the check).
//
// On every event we re-read the customer from the RevenueCat REST API rather than trusting the
// event payload, so out-of-order or duplicate events always converge on the true state.
// The app calls Purchases.logIn(<supabase user id>), so app_user_id is our users.id.

import { applySnapshot, fetchSubscriber, snapshotFromSubscriber } from "../_shared/entitlement.ts";
import { HttpError, json, readJson, requireEnv, serve } from "../_shared/http.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RcEvent = {
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  transferred_from?: string[];
  transferred_to?: string[];
};

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

serve(async (req) => {
  const expected = requireEnv("REVENUECAT_WEBHOOK_AUTH");
  const got = req.headers.get("Authorization") ?? "";
  if (!timingSafeEqual(got, expected) && !timingSafeEqual(got, `Bearer ${expected}`)) {
    throw new HttpError(401, "unauthorized", "Bad webhook authorization.");
  }

  const { event } = await readJson<{ event?: RcEvent }>(req);
  if (!event) throw new HttpError(400, "missing_event", "No event in body.");
  if (event.type === "TEST") return json({ ok: true, test: true });

  // Every Supabase user this event might touch (purchases, transfers between accounts, aliases).
  const ids = new Set(
    [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? []), ...(event.transferred_from ?? []), ...(event.transferred_to ?? [])]
      .filter((id): id is string => typeof id === "string" && UUID.test(id)),
  );

  const results: Record<string, string> = {};
  for (const id of ids) {
    const sub = await fetchSubscriber(id);
    if (!sub) throw new HttpError(500, "missing_secret", "Set REVENUECAT_SECRET_API_KEY so the webhook can read subscriptions.");
    const snap = snapshotFromSubscriber(sub);
    try {
      await applySnapshot(id, snap);
      results[id] = snap.plan_status;
    } catch (err) {
      // Unknown user (e.g. deleted account): acknowledge so RevenueCat stops retrying.
      console.warn("[revenuecat-webhook]", err);
      results[id] = "skipped";
    }
  }

  console.log(`[revenuecat-webhook] ${event.type}`, results);
  return json({ ok: true, updated: results });
});
