// delete-account: permanent account deletion (Google Play requirement).
//
// POST { confirm: "DELETE" } with the user's access token in Authorization.
// 1. Verifies the caller's JWT.
// 2. Removes every file under <user id>/ in the avatars and speaking-recordings buckets.
// 3. Deletes the user's rows (mistake_vault, daily_roadmap, weakness_tracker, user_attempts, users).
// 4. Optionally deletes the RevenueCat customer record (if REVENUECAT_SECRET_API_KEY is set).
//    This does NOT cancel a Google Play subscription; the app must tell the user to cancel in Play.
// 5. Calls auth.admin.deleteUser(user.id).

import { HttpError, json, readJson, serve } from "../_shared/http.ts";
import { adminClient, requireUser } from "../_shared/supabase.ts";

const BUCKETS = ["avatars", "speaking-recordings"];
// Children first, so foreign keys never block a delete.
const TABLES = ["mistake_vault", "daily_roadmap", "weakness_tracker", "user_attempts", "users"] as const;

/** Lists every object path under `prefix` (recursing into folders). */
async function listAll(bucket: string, prefix: string): Promise<string[]> {
  const storage = adminClient().storage.from(bucket);
  const paths: string[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await storage.list(prefix, { limit: pageSize, offset });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    if (!data || data.length === 0) break;
    for (const entry of data) {
      const path = `${prefix}/${entry.name}`;
      // Folders come back without an id.
      if (entry.id === null) paths.push(...(await listAll(bucket, path)));
      else paths.push(path);
    }
    if (data.length < pageSize) break;
  }
  return paths;
}

async function purgeStorage(userId: string): Promise<Record<string, number>> {
  const removed: Record<string, number> = {};
  for (const bucket of BUCKETS) {
    const paths = await listAll(bucket, userId);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await adminClient().storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw new Error(`remove from ${bucket}: ${error.message}`);
    }
    removed[bucket] = paths.length;
  }
  return removed;
}

async function deleteRevenueCatCustomer(userId: string): Promise<void> {
  const key = Deno.env.get("REVENUECAT_SECRET_API_KEY");
  if (!key) return;
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!res.ok && res.status !== 404) console.warn(`[delete-account] RevenueCat delete returned ${res.status}`);
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<{ confirm?: string }>(req);
  if (body.confirm !== "DELETE") {
    throw new HttpError(400, "confirmation_required", 'Type DELETE to confirm that you want to delete your account.');
  }

  const db = adminClient();
  const files = await purgeStorage(user.id);

  for (const table of TABLES) {
    const column = table === "users" ? "id" : "user_id";
    const { error } = await db.from(table).delete().eq(column, user.id);
    // A table that doesn't exist yet on this project shouldn't block deletion.
    if (error && error.code !== "42P01") throw new Error(`delete from ${table}: ${error.message}`);
  }

  await deleteRevenueCatCustomer(user.id);

  const { error: authError } = await db.auth.admin.deleteUser(user.id);
  if (authError) throw new Error(`auth delete: ${authError.message}`);

  console.log(`[delete-account] deleted ${user.id}`, files);
  return json({ deleted: true, files_removed: files });
});
