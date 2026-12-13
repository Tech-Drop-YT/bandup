import { Platform } from "react-native";

/**
 * Local study reminders. BandUp never asks for a push token: Expo Go on Android
 * can't hand one out (SDK 53+), so reminders are scheduled on the device instead.
 * Every step here is guarded; nothing in this file ever throws.
 */
const CHANNEL_ID = "default";
const DAILY_ID = "bandup-daily-study";

async function load() {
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
      importance: N.AndroidImportance.DEFAULT,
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

/** Schedules (or re-schedules) one local reminder every day at the given time. */
export async function scheduleDailyStudyReminder(targetBand: number, hour = 19, minute = 0): Promise<boolean> {
  const N = await load();
  if (!N) return false;
  try {
    await N.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined);
    await N.scheduleNotificationAsync({
      identifier: DAILY_ID,
      content: {
        title: `You're 1 step closer to Band ${targetBand.toFixed(1)}!`,
        body: "Your daily IELTS practice is ready. Keep your streak alive.",
      },
      trigger: {
        type: N.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
      },
    });
    return true;
  } catch (error) {
    console.warn("[reminders] could not schedule the daily reminder", error);
    return false;
  }
}
