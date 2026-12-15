import { Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";

/**
 * Server push (the send-reminders Edge Function) needs an Expo push token, which only a
 * development or Play Store build can get: Expo Go on Android has no remote push since SDK 53,
 * and the token needs an EAS project id (`npx eas init` adds it to app.json). Until both are
 * true this quietly does nothing and the phone's local reminders do all the work.
 */
let lastSent = "";

export function canUseServerPush(): boolean {
  if (Platform.OS === "web") return false;
  if (isRunningInExpoGo()) return false;
  return !!projectId();
}

function projectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

function deviceTimezone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

/** Saves this phone's push token with the user's reminder time. `localUntil`: last local reminder. */
export async function registerPushToken(localUntil: string | null): Promise<void> {
  if (!canUseServerPush()) return;
  const sb = getSupabase();
  if (!sb || !useAuthStore.getState().user) return;
  try {
    const N = await import("expo-notifications");
    if (!(await N.getPermissionsAsync()).granted) return;
    const { data: token } = await N.getExpoPushTokenAsync({ projectId: projectId() ?? undefined });
    const o = useOnboardingStore.getState();
    const payload = {
      p_token: token,
      p_platform: Platform.OS,
      p_timezone: deviceTimezone(),
      p_hour: o.reminderHour,
      p_minute: o.reminderMinute,
      p_enabled: o.remindersOn,
      p_local_until: localUntil,
    };
    const key = JSON.stringify({ userId: useAuthStore.getState().user?.id ?? null, ...payload });
    if (key === lastSent) return;
    const { error } = await sb.rpc("register_push_token", payload);
    if (error) console.warn("[push] could not save token", error.message);
    else lastSent = key;
  } catch (error) {
    console.warn("[push] token unavailable", error);
  }
}
