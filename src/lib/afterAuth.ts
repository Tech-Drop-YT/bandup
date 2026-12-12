import { router } from "expo-router";
import { PAYWALL_ENABLED } from "@/config/flags";
import { hasProAccess, refreshEntitlement } from "@/lib/revenuecat";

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
 * The step after the reminders screen: the BandUp Pro paywall for anyone without an active
 * trial or Pro plan (only while PAYWALL_ENABLED is true), otherwise straight into the tabs.
 */
export async function goAfterRemindersStep(): Promise<void> {
  if (PAYWALL_ENABLED) {
    await refreshEntitlement();
    if (!hasProAccess()) {
      router.replace("/paywall");
      return;
    }
  }
  router.replace("/home");
}

/**
 * Where to go once someone has signed up or logged in (email, OTP or Google):
 * 1. the reminders screen, unless notifications are already allowed (or blocked for good);
 * 2. the BandUp Pro paywall, when PAYWALL_ENABLED and there's no active trial/Pro;
 * 3. the main tabs.
 */
export async function goAfterAuth(): Promise<void> {
  const ask = await shouldAskForNotifications();
  if (ask) router.replace("/onboarding/notifications");
  else await goAfterRemindersStep();
}
