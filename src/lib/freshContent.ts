/**
 * Keeps content fresh: every attempt gets questions the student hasn't seen, or has seen the
 * fewest times and longest ago, instead of the same set again.
 *
 * History lives on the phone (useSeenStore) and, once signed in, in public.user_seen_content,
 * so it follows the account to a new phone. Before sign-up (the Quick Band Check comes first)
 * nothing ties a new install to an old account, so the pick is random among the fresh sets:
 * a reinstall with a new account will almost always get different questions.
 */
import { getSupabase } from "@/lib/supabase";
import { LISTENING_SETS, READING_SETS, SPEAKING_SETS, WRITING_SETS, type DiagnosticPicks } from "@/content/diagnostic";
import { useSeenStore, type SeenEntry } from "@/store/useSeenStore";

type Kind = keyof DiagnosticPicks;

export const diagKey = (id: string) => `diag:${id}`;
export const testKey = (id: string) => `test:${id}`;

/**
 * The least-seen items, least recently seen first; random among items that tie (e.g. all
 * never seen). `exclude` keeps an item out unless nothing else is left.
 */
export function pickFresh<T>(items: T[], keyOf: (item: T) => string, opts: { exclude?: string[]; random?: () => number } = {}): T | undefined {
  if (!items.length) return undefined;
  const seen = useSeenStore.getState().seen;
  const pool = items.filter((i) => !opts.exclude?.includes(keyOf(i)));
  const list = pool.length ? pool : items;
  const score = (i: T) => seen[keyOf(i)] ?? { n: 0, t: 0 };
  const minN = Math.min(...list.map((i) => score(i).n));
  const least = list.filter((i) => score(i).n === minN);
  const oldest = Math.min(...least.map((i) => score(i).t));
  // Seen ones: the oldest. Never seen (t = 0): any of them.
  const ties = minN === 0 ? least : least.filter((i) => score(i).t === oldest);
  const r = opts.random ?? Math.random;
  return ties[Math.floor(r() * ties.length) % ties.length];
}

/** Sorts items so the freshest come first (least seen, then least recently). Stable otherwise. */
export function freshFirst<T>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = useSeenStore.getState().seen;
  return items
    .map((item, i) => ({ item, i, s: seen[keyOf(item)] ?? { n: 0, t: 0 } }))
    .sort((a, b) => a.s.n - b.s.n || a.s.t - b.s.t || a.i - b.i)
    .map((x) => x.item);
}

const POOLS: Record<Kind, { id: string }[]> = { listening: LISTENING_SETS, reading: READING_SETS, writing: WRITING_SETS, speaking: SPEAKING_SETS };

/**
 * The Quick Band Check sets for this attempt. A plan already made (the student left half-way)
 * is kept, so reopening the app doesn't reshuffle what they were reading.
 */
export function planDiagnostic(): DiagnosticPicks {
  const store = useSeenStore.getState();
  const plan = { ...store.plan };
  for (const kind of Object.keys(POOLS) as Kind[]) {
    if (plan[kind] && POOLS[kind].some((s) => s.id === plan[kind])) continue;
    plan[kind] = pickFresh(POOLS[kind], (s) => diagKey(s.id))!.id;
  }
  store.setPlan(plan);
  return plan as DiagnosticPicks;
}

/** A stage was finished or skipped: count its set as seen and plan a different one next time. */
export function finishDiagnosticStage(kind: Kind, id: string) {
  recordSeen([diagKey(id)]);
  const store = useSeenStore.getState();
  const plan = { ...store.plan };
  delete plan[kind];
  store.setPlan(plan);
}

// ---------------------------------------------------------------------------
// Account copy (public.user_seen_content)
// ---------------------------------------------------------------------------

let accountId: string | null = null;
let tableMissing = false;

/** Counts content as seen here and, when signed in, on the account. */
export function recordSeen(keys: string[]) {
  if (!keys.length) return;
  useSeenStore.getState().markSeen(keys, accountId == null);
  const id = accountId;
  if (!id) return;
  void pushSeen(id, keys).then((ok) => {
    if (ok || tableMissing) return;
    // Upload failed (offline?): queue them, and let the next profile load sync again.
    useSeenStore.getState().addPending(keys);
    if (syncedFor === id) syncedFor = null;
  });
}

/** True once the rows are on the account. */
async function pushSeen(userId: string, keys: string[]): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || tableMissing) return false;
  const seen = useSeenStore.getState().seen;
  const rows = keys
    .filter((k) => seen[k])
    .map((k) => ({ user_id: userId, item_key: k, kind: k.split(":")[0], times: seen[k].n, last_seen_at: new Date(seen[k].t).toISOString() }));
  if (!rows.length) return true;
  const { error } = await sb.from("user_seen_content").upsert(rows, { onConflict: "user_id,item_key" });
  if (error) noteError(error.message);
  return !error;
}

function noteError(message: string) {
  // The migration may not be run yet: work from the phone's copy and stop asking.
  if (/user_seen_content|schema cache|does not exist/i.test(message)) tableMissing = true;
  console.warn("[fresh] seen history not synced:", message);
}

/**
 * After sign-in: pulls the account's history (so a new phone skips what this account has
 * done) and uploads what this phone saw before signing in (the Quick Band Check).
 */
export async function syncSeen(userId: string): Promise<void> {
  accountId = userId;
  const sb = getSupabase();
  if (!sb || tableMissing) return;
  const { data, error } = await sb.from("user_seen_content").select("item_key, times, last_seen_at").eq("user_id", userId).limit(2000);
  if (error) {
    noteError(error.message);
    // Missing table: nothing to retry. Anything else (offline): let the next profile load try again.
    if (tableMissing) return;
    throw new Error(error.message);
  }
  const remote: Record<string, SeenEntry> = {};
  for (const r of data ?? []) remote[String(r.item_key)] = { n: Number(r.times) || 1, t: Date.parse(String(r.last_seen_at)) || 0 };
  const local = useSeenStore.getState().seen;
  // Only what this phone saw while signed out goes up, never history merged from another account.
  const pending = useSeenStore.getState().pending;
  const toPush = Object.keys(pending).filter((k) => local[k] && (!remote[k] || remote[k].n < local[k].n || remote[k].t < local[k].t));
  useSeenStore.getState().merge(remote);
  dropSeenFromPlan();
  // Keep the signed-out history until it is safely on the account.
  if (toPush.length && !(await pushSeen(userId, toPush))) {
    if (tableMissing) return;
    throw new Error("seen history upload failed"); // retried on the next profile load
  }
  useSeenStore.getState().clearPending(Object.keys(pending));
}

/** A plan made before the account's history arrived may name sets it has done: re-pick those. */
function dropSeenFromPlan() {
  const store = useSeenStore.getState();
  const plan = { ...store.plan };
  let changed = false;
  for (const kind of Object.keys(plan) as Kind[]) {
    const id = plan[kind];
    if (id && (store.seen[diagKey(id)]?.n ?? 0) > 0) {
      delete plan[kind];
      changed = true;
    }
  }
  if (changed) store.setPlan(plan);
}

/** Signed out: stop writing to that account. The phone keeps its own history. */
export function forgetSeenAccount() {
  accountId = null;
  syncedFor = null;
}

let syncedFor: string | null = null;

/** syncSeen once per sign-in (profile reloads after every attempt shouldn't re-read it). */
export function syncSeenOnce(userId: string): Promise<void> {
  if (syncedFor === userId) return Promise.resolve();
  syncedFor = userId;
  return syncSeen(userId).catch((e) => {
    syncedFor = null;
    console.warn("[fresh] sync failed", e);
  });
}
