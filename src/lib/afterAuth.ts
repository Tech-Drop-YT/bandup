import { router } from "expo-router";

/**
 * True when the reminders screen is worth showing: permission isn't granted yet
 * and the OS still lets us ask. Never throws (Expo Go can reject parts of this).
 */
export async function shouldAskForNotifications(): Promise<boolean> {
  try {
    const Notifications = await import("expo-notifications");
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return false;
    return current.canAskAgain !== false;
  } catch {
    return false;
  }
}

/**
 * Where to go once someone has signed up or logged in: the reminders screen
 * first, unless notifications are already allowed (or blocked for good).
 */
export async function goAfterAuth(): Promise<void> {
  const ask = await shouldAskForNotifications();
  router.replace(ask ? "/onboarding/notifications" : "/home");
}
