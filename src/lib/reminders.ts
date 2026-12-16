import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getSupabase } from "@/lib/supabase";
import { friendlyName, localDay, planReminders, type PlannedReminder } from "@/lib/reminderPlan";
import { registerPushToken } from "@/lib/pushToken";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";

/**
 * Kilo's study reminders, scheduled on the phone. Local notifications fire even when the app
 * is closed and work in Expo Go, so this is the main engine. Each time the app opens (or a
 * lesson ends) the whole chain is planned again from scratch:
 *   today/tomorrow: a daily nudge (or a Fix-it drill / exam countdown) + a streak saver at 21:30,
 *   then, if they stay away: day 2, 3, 5, 7, 10, 14 comeback messages and a goodbye on day 21.
 * Copy: supabase/functions/_shared/reminderMessages.json. Planning: src/lib/reminderPlan.ts.
 * Every step here is guarded; nothing in this file ever throws.
 */
const CHANNEL_ID = "default";
const ID_PREFIX = "bandup-";
const STATE_PREFIX = "bandup-reminders-v1:";
const RECENT_LIMIT = 30;

type Saved = {
  recent: string[];
  scheduled: { messageId: string; at: string }[];
  studiedOn?: string;
  pendingDrills?: number;
};

async function load() {
  if (Platform.OS === "web") return null;
  try {
    return await import("expo-notifications");
  } catch (error) {
    console.warn("[reminders] expo-notifications unavailable", error);
    return null;
  }
}

/** Creates the Android channel. Expo Go can throw a NullPointerException here; that's fine. */
async function ensureChannel(N: typeof import("expo-notifications")): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await N.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Study reminders",
      importance: N.AndroidImportance.HIGH,
      lightColor: "#2F6BFF",
    });
  } catch (error) {
    console.warn("[reminders] could not create the Android channel", error);
  }
}

/** Asks for permission (channel first on Android). Returns true when allowed. */
export async function requestReminderPermission(): Promise<boolean> {
  const N = await load();
  if (!N) return false;
  await ensureChannel(N);
  try {
    const existing = await N.getPermissionsAsync();
    if (existing.granted) return true;
    const result = await N.requestPermissionsAsync();
    return result.granted;
  } catch (error) {
    console.warn("[reminders] permission request failed", error);
    return false;
  }
}

/** One state per account, so a second account on the phone starts fresh. */
function stateKey(): string | null {
  const id = useAuthStore.getState().user?.id;
  return id ? STATE_PREFIX + id : null;
}

async function readState(): Promise<Saved> {
  const key = stateKey();
  if (!key) return { recent: [], scheduled: [] };
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) return { recent: [], scheduled: [], ...(JSON.parse(raw) as Partial<Saved>) };
  } catch {
    /* fresh state */
  }
  return { recent: [], scheduled: [] };
}

/** Merges with what's stored now, so a lesson finished mid-sync never loses `studiedOn`. */
async function writeState(s: Saved): Promise<void> {
  const key = stateKey();
  if (!key) return;
  try {
    const latest = await readState();
    const studiedOn = [latest.studiedOn, s.studiedOn].filter((d): d is string => !!d).sort().pop();
    await AsyncStorage.setItem(key, JSON.stringify({ ...s, studiedOn }));
  } catch {
    /* not critical */
  }
}

/** Mistake Vault cards waiting for a drill. Falls back to the last known count offline. */
async function countPendingDrills(userId: string, fallback: number): Promise<number> {
  const sb = getSupabase();
  if (!sb) return fallback;
  try {
    const query = sb.from("mistake_vault").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_archived", false);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
    const res = await Promise.race([query, timeout]);
    if (!res || res.error) return fallback;
    return res.count ?? fallback;
  } catch {
    return fallback;
  }
}

async function cancelOurs(N: typeof import("expo-notifications")): Promise<void> {
  try {
    const all = await N.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith(ID_PREFIX)).map((n) => N.cancelScheduledNotificationAsync(n.identifier).catch(() => undefined)));
  } catch (error) {
    console.warn("[reminders] could not clear old reminders", error);
  }
}

/** Remembers that they studied today, then re-plans (no streak-saver tonight, no nudge). */
export function noteStudiedToday(): void {
  void (async () => {
    const s = await readState();
    await writeState({ ...s, studiedOn: localDay(new Date()) });
    syncReminders();
  })();
}

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Re-plans every reminder. Debounced and never runs twice at once; safe to call often. */
export function syncReminders(): void {
  if (Platform.OS === "web") return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (running) {
      again = true;
      return;
    }
    running = doSync()
      .catch((error) => console.warn("[reminders] sync failed", error))
      .finally(() => {
        running = null;
        if (again) {
          again = false;
          syncReminders();
        }
      });
  }, 1200);
}

/** For a preview in dev tools: what would be scheduled right now. */
export async function previewReminders(): Promise<PlannedReminder[]> {
  return (await buildPlan())?.plan ?? [];
}

async function buildPlan(): Promise<{ plan: PlannedReminder[]; state: Saved } | null> {
  const { user, profile } = useAuthStore.getState();
  if (!user) return null;
  const onboarding = useOnboardingStore.getState();
  const state = await readState();
  const now = new Date();

  // Anything already shown counts as "recent", so the same joke doesn't come back for a while.
  const delivered = state.scheduled.filter((s) => new Date(s.at).getTime() <= now.getTime()).map((s) => s.messageId);
  const recent = [...state.recent.filter((id) => !delivered.includes(id)), ...delivered].slice(-RECENT_LIMIT);

  const serverDay = profile?.last_active_date ?? null;
  const lastStudyDay = [serverDay, state.studiedOn ?? null].filter((d): d is string => !!d).sort().pop() ?? null;
  const pendingDrills = await countPendingDrills(user.id, state.pendingDrills ?? 0);

  const plan = planReminders({
    now,
    hour: onboarding.reminderHour,
    minute: onboarding.reminderMinute,
    lastStudyDay,
    streak: profile?.streak_count ?? 0,
    name: friendlyName(profile?.full_name ?? (user.user_metadata?.full_name as string | undefined)),
    targetBand: profile?.target_band ?? onboarding.targetBand,
    examDate: profile?.exam_date ?? onboarding.examDate,
    pendingDrills,
    recent,
  });
  return { plan, state: { ...state, recent, pendingDrills } };
}

async function doSync(): Promise<void> {
  // Until the saved session is restored we can't tell "signed out" from "still loading":
  // touching the schedule now would wipe a good chain. The auth change re-runs the sync.
  if (!useAuthStore.getState().initialized) return;
  const N = await load();
  if (!N) return;
  let granted = false;
  try {
    granted = (await N.getPermissionsAsync()).granted;
  } catch {
    granted = false;
  }
  await cancelOurs(N);
  const built = await buildPlan();
  if (!built) return;
  const { plan, state } = built;
  // Off in phone settings, or switched off in Profile: nothing scheduled.
  if (!granted || !useOnboardingStore.getState().remindersOn) {
    await writeState({ ...state, scheduled: [] });
    // Tell the server too, so no win-back push arrives after they switched reminders off.
    void registerPushToken(null);
    return;
  }

  await ensureChannel(N);
  const scheduled: Saved["scheduled"] = [];
  for (const [i, r] of plan.entries()) {
    try {
      await N.scheduleNotificationAsync({
        identifier: `${ID_PREFIX}${i}-${r.category}`,
        content: {
          title: r.title,
          body: r.body,
          sound: "default",
          data: { kind: "bandup-reminder", url: r.url, messageId: r.messageId },
          ...(Platform.OS === "android" ? { color: "#2F6BFF" } : {}),
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DATE,
          date: r.at,
          ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
        },
      });
      scheduled.push({ messageId: r.messageId, at: r.at.toISOString() });
    } catch (error) {
      console.warn("[reminders] could not schedule", r.category, error);
    }
  }
  await writeState({ ...state, scheduled });

  // Dev/production builds only: tell the server how far the phone has it covered, so the
  // send-reminders function only steps in after Kilo's goodbye. No-op in Expo Go.
  // Only claim coverage when every reminder made it, so the server can fill any gap.
  const last = scheduled.length === plan.length ? (scheduled[scheduled.length - 1]?.at ?? null) : null;
  void registerPushToken(last);
}

/** Opens the screen a tapped reminder points at, once the main tabs are on screen. */
let pendingUrl: string | null = null;
let tabsReady = false;
let navigate: ((url: string) => void) | null = null;

export function setReminderNavigator(fn: ((url: string) => void) | null): void {
  navigate = fn;
}

export function setTabsReady(ready: boolean): void {
  tabsReady = ready;
  flushPendingUrl();
}

export function openFromReminder(url: string | undefined): void {
  if (!url) return;
  pendingUrl = url;
  flushPendingUrl();
}

function flushPendingUrl(): void {
  if (!pendingUrl || !tabsReady || !navigate) return;
  const url = pendingUrl;
  pendingUrl = null;
  if (url !== "/home") navigate(url);
}
