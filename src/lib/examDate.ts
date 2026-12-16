import { Alert, Platform } from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";
import { replanAfterChange } from "@/lib/studyPlan";
import { fromIsoDate, isoDaysFromToday, toIsoDate, useOnboardingStore } from "@/store/useOnboardingStore";

/** Saves the exam date on the phone and on the account (public.users.exam_date). */
export async function saveExamDate(iso: string | null): Promise<void> {
  const onboarding = useOnboardingStore.getState();
  const before = { examDate: onboarding.examDate, examPreset: onboarding.examPreset };
  if (iso) onboarding.setExamDate(iso);
  const { user, profile } = useAuthStore.getState();
  const previous = profile?.exam_date ?? null;
  if (profile) useAuthStore.setState({ profile: { ...profile, exam_date: iso } });
  const sb = getSupabase();
  if (!sb || !user) {
    replanAfterChange();
    return;
  }
  const { error } = await sb.from("users").update({ exam_date: iso }).eq("id", user.id);
  if (!error) {
    // The plan follows the countdown, so a new date rebuilds today's plan (if nothing is done yet).
    replanAfterChange();
    return;
  }
  // Put the old date back so the phone never shows a date the account doesn't have.
  console.warn("[exam-date] save failed", error.message);
  useOnboardingStore.setState(before);
  const now = useAuthStore.getState().profile;
  if (now) useAuthStore.setState({ profile: { ...now, exam_date: previous } });
  Alert.alert("Couldn't save your exam date", "Check your connection and try again.");
}

export function oneYearFromToday(): Date {
  const t = new Date();
  return new Date(t.getFullYear() + 1, t.getMonth(), t.getDate());
}

/**
 * Opens the date picker for the exam date (Android dialog). Returns false where an inline
 * picker is needed instead (iOS), so the caller can show one.
 */
export function pickExamDate(current: string | null): boolean {
  if (Platform.OS !== "android") return false;
  const today = new Date();
  DateTimePickerAndroid.open({
    value: fromIsoDate(current ?? isoDaysFromToday(60)),
    mode: "date",
    minimumDate: today,
    maximumDate: oneYearFromToday(),
    onValueChange: (_event, date) => void saveExamDate(toIsoDate(date)),
  });
  return true;
}
