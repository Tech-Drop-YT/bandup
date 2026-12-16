import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { router } from "expo-router";
import { noteStudiedToday, openFromReminder, setReminderNavigator, syncReminders } from "@/lib/reminders";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { useReportStore } from "@/store/useReportStore";

type Data = { kind?: string; url?: string } | undefined;

/**
 * Mounted once in the root layout. Keeps Kilo's reminders planned (app opened, profile or
 * settings changed, a test finished) and opens the right screen when a reminder is tapped.
 */
export function useReminders(): void {
  useEffect(() => {
    if (Platform.OS === "web") return;
    let alive = true;
    const subs: { remove: () => void }[] = [];

    setReminderNavigator((url) => router.push(url as never));

    void (async () => {
      try {
        const N = await import("expo-notifications");
        if (!alive) return;
        // While BandUp is open, a study reminder would only nag: keep it out of sight.
        N.setNotificationHandler({
          handleNotification: async (n) => {
            const reminder = (n.request.content.data as Data)?.kind === "bandup-reminder";
            return { shouldShowBanner: !reminder, shouldShowList: !reminder, shouldPlaySound: !reminder, shouldSetBadge: false };
          },
        });
        subs.push(N.addNotificationResponseReceivedListener((r) => openFromReminder((r.notification.request.content.data as Data)?.url)));
        // Cold start: the app was opened by tapping a reminder.
        const last = await N.getLastNotificationResponseAsync();
        if (alive && last) {
          openFromReminder((last.notification.request.content.data as Data)?.url);
          await N.clearLastNotificationResponseAsync().catch(() => undefined);
        }
      } catch (error) {
        console.warn("[reminders] listeners unavailable", error);
      }
    })();

    syncReminders();
    subs.push(AppState.addEventListener("change", (s) => s === "active" && syncReminders()));

    // Signed in/out, profile reloaded (streak, last study day), or reminder settings changed.
    subs.push({
      remove: useAuthStore.subscribe((s, prev) => {
        if (s.initialized !== prev.initialized || s.user?.id !== prev.user?.id || s.profile !== prev.profile) syncReminders();
      }),
    });
    subs.push({
      remove: useOnboardingStore.subscribe((s, prev) => {
        if (s.remindersOn !== prev.remindersOn || s.reminderHour !== prev.reminderHour || s.reminderMinute !== prev.reminderMinute) syncReminders();
      }),
    });
    // A Listening/Reading/Writing/Speaking/Mock result was just made: today counts as studied.
    subs.push({
      remove: useReportStore.subscribe((s, prev) => {
        const added = Object.keys(s.reports).filter((id) => !prev.reports[id]);
        if (added.some((id) => Date.now() - new Date(s.reports[id].createdAt).getTime() < 15 * 60_000)) noteStudiedToday();
      }),
    });

    return () => {
      alive = false;
      setReminderNavigator(null);
      subs.forEach((s) => s.remove());
    };
  }, []);
}
