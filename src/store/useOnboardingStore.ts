import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type IeltsModule = "academic" | "general";
export type TargetBand = 6.0 | 6.5 | 7.0 | 7.5 | 8.0;
export type ExamPreset = "30d" | "60d" | "90d" | "unbooked";

export const MIN_DAILY_MINUTES = 10;
export const MAX_DAILY_MINUTES = 120;
export const DAILY_MINUTES_STEP = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days each preset plans for. "unbooked" plans a 60-day runway until a date is booked. */
export const PRESET_DAYS: Record<ExamPreset, number> = {
  "30d": 30,
  "60d": 60,
  "90d": 90,
  unbooked: 60,
};

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** ISO date (YYYY-MM-DD) for `days` from today, in local time. */
export function isoDaysFromToday(days: number): string {
  const d = startOfToday();
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parses a YYYY-MM-DD string as a local date. */
export function fromIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Whole days from today until the given ISO date (never negative). */
export function daysUntil(iso: string): number {
  return Math.max(0, Math.round((fromIsoDate(iso).getTime() - startOfToday().getTime()) / DAY_MS));
}

export function clampMinutes(minutes: number): number {
  return Math.min(MAX_DAILY_MINUTES, Math.max(MIN_DAILY_MINUTES, minutes));
}

type OnboardingState = {
  module: IeltsModule;
  targetBand: TargetBand;
  /** ISO date string (YYYY-MM-DD). Defaults to 60 days from today. */
  examDate: string;
  /** null once the student picks their own date in the calendar. */
  examPreset: ExamPreset | null;
  dailyMinutes: number;
  notificationsEnabled: boolean;
  /** Kilo's study reminders (Profile switch). Needs phone permission too. */
  remindersOn: boolean;
  /** Local time of the daily reminder. */
  reminderHour: number;
  reminderMinute: number;

  setModule: (module: IeltsModule) => void;
  setTargetBand: (band: TargetBand) => void;
  setExamPreset: (preset: ExamPreset) => void;
  setExamDate: (iso: string) => void;
  setDailyMinutes: (minutes: number) => void;
  stepDailyMinutes: (direction: 1 | -1) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setRemindersOn: (on: boolean) => void;
  setReminderTime: (hour: number, minute: number) => void;
  reset: () => void;
};

const initialState = {
  module: "academic" as IeltsModule,
  targetBand: 7.0 as TargetBand,
  examDate: isoDaysFromToday(60),
  examPreset: "60d" as ExamPreset | null,
  dailyMinutes: 45,
  notificationsEnabled: false,
  remindersOn: true,
  reminderHour: 19,
  reminderMinute: 0,
};

export const useOnboardingStore = create<OnboardingState>()(persist((set) => ({
  ...initialState,

  setModule: (module) => set({ module }),
  setTargetBand: (targetBand) => set({ targetBand }),
  setExamPreset: (preset) => set({ examPreset: preset, examDate: isoDaysFromToday(PRESET_DAYS[preset]) }),
  setExamDate: (iso) =>
    set(() => {
      const days = daysUntil(iso);
      const match = (["30d", "60d", "90d"] as const).find((p) => PRESET_DAYS[p] === days) ?? null;
      return { examDate: iso, examPreset: match };
    }),
  setDailyMinutes: (minutes) => set({ dailyMinutes: clampMinutes(minutes) }),
  stepDailyMinutes: (direction) => set((s) => ({ dailyMinutes: clampMinutes(s.dailyMinutes + direction * DAILY_MINUTES_STEP) })),
  setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
  setRemindersOn: (remindersOn) => set({ remindersOn }),
  setReminderTime: (reminderHour, reminderMinute) => set({ reminderHour, reminderMinute }),
  reset: () => set({ ...initialState, examDate: isoDaysFromToday(60) }),
}), {
  name: "bandup-onboarding",
  storage: createJSONStorage(() => AsyncStorage),
  partialize: (s) => ({ module: s.module, targetBand: s.targetBand, examDate: s.examDate, examPreset: s.examPreset, dailyMinutes: s.dailyMinutes, notificationsEnabled: s.notificationsEnabled, remindersOn: s.remindersOn, reminderHour: s.reminderHour, reminderMinute: s.reminderMinute }),
}));

/** Rough hours of practice between today and the exam. */
export function totalPracticeHours(dailyMinutes: number, examDate: string): number {
  return Math.round((dailyMinutes * daysUntil(examDate)) / 60);
}

/** One line describing what a day of practice looks like at this pace. */
export function dailyPlanSummary(minutes: number): string {
  if (minutes < 20) return "1 quick micro-drill daily";
  if (minutes < 40) return "2 micro-drills + 1 short review daily";
  if (minutes < 60) return "1 micro-drill + 1 Writing or Speaking task daily";
  if (minutes < 90) return "2 micro-drills + 1 Writing and 1 Speaking task daily";
  return "A full mock section + targeted drills daily";
}

export function formatExamDate(iso: string): string {
  return fromIsoDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
