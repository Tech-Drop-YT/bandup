import { Platform } from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";
import { fromIsoDate, isoDaysFromToday, toIsoDate, useOnboardingStore } from "@/store/useOnboardingStore";

/** Saves the exam date on the phone and on the account (public.users.exam_date). */
export async function saveExamDate(iso: string | null): Promise<void> {
  if (iso) useOnboardingStore.getState().setExamDate(iso);
  const { user, profile } = useAuthStore.getState();
  if (profile) useAuthStore.setState({ profile: { ...profile, exam_date: iso } });
  const sb = getSupabase();
  if (!sb || !user) return;
  const { error } = await sb.from("users").update({ exam_date: iso }).eq("id", user.id);
  if (error) console.warn("[exam-date] save failed", error.message);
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
    maximumDate: new Date(today.getFullYear() + 1, today.getMonth(), today.getDate()),
    onValueChange: (_event, date) => void saveExamDate(toIsoDate(date)),
  });
  return true;
}
