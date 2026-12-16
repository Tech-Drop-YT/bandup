import { Alert } from "react-native";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";
import { clampMinutes, useOnboardingStore, type TargetBand } from "@/store/useOnboardingStore";
import { useRoadmapStore } from "@/store/useRoadmapStore";

export type ReplanResult = "now" | "tomorrow" | "failed";

/**
 * Asks Home to rebuild today's plan after a study setting changed. Today's plan is only
 * replaced when nothing on it is done yet, so half-finished progress never disappears.
 */
export function replanAfterChange(): "now" | "tomorrow" {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) return "now";
  return useRoadmapStore.getState().requestReplan(userId);
}

/**
 * Saves the target band and/or daily goal on the phone and on the account
 * (public.users.target_band, daily_minutes), then re-plans. Rolls back on a failed save.
 */
export async function saveStudyPlan(change: { targetBand?: TargetBand; dailyMinutes?: number }): Promise<ReplanResult> {
  const onboarding = useOnboardingStore.getState();
  const before = {
    targetBand: onboarding.targetBand,
    dailyMinutes: onboarding.dailyMinutes,
  };
  const minutes = change.dailyMinutes != null ? clampMinutes(change.dailyMinutes) : undefined;
  if (change.targetBand != null) onboarding.setTargetBand(change.targetBand);
  if (minutes != null) onboarding.setDailyMinutes(minutes);

  const { user, profile } = useAuthStore.getState();
  const previous = profile ? { target_band: profile.target_band, daily_minutes: profile.daily_minutes } : null;
  const patch: { target_band?: number; daily_minutes?: number } = {};
  if (change.targetBand != null) patch.target_band = change.targetBand;
  if (minutes != null) patch.daily_minutes = minutes;
  if (profile) useAuthStore.setState({ profile: { ...profile, ...patch } });

  const sb = getSupabase();
  if (sb && user) {
    const { error } = await sb.from("users").update(patch).eq("id", user.id);
    if (error) {
      console.warn("[study-plan] save failed", error.message);
      useOnboardingStore.setState(before);
      const now = useAuthStore.getState().profile;
      if (now && previous) useAuthStore.setState({ profile: { ...now, ...previous } });
      Alert.alert("Couldn't save your study plan", "Check your connection and try again.");
      return "failed";
    }
  }
  return replanAfterChange();
}
