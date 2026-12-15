import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

const SEEN_MAX = 400;

type Mastery = { level: number; masteredAt?: string; rounds: number };

type CoachState = {
  /** Practice item keys seen recently, newest last, so lessons don't repeat the same items. */
  seen: string[];
  /** concept id -> how far the student got. level 3 = mastered. */
  mastery: Record<string, Mastery>;
  markSeen: (keys: string[]) => void;
  record: (conceptId: string, mastered: boolean, rounds: number) => void;
};

/** Coach-lesson memory on the phone: what was practised recently and which rules are mastered. */
export const useCoachStore = create<CoachState>()(
  persist(
    (set) => ({
      seen: [],
      mastery: {},
      markSeen: (keys) =>
        set((s) => {
          const fresh = keys.filter((k) => k && !s.seen.includes(k));
          return fresh.length ? { seen: [...s.seen, ...fresh].slice(-SEEN_MAX) } : s;
        }),
      record: (conceptId, mastered, rounds) =>
        set((s) => {
          const prev = s.mastery[conceptId] ?? { level: 0, rounds: 0 };
          const level = mastered ? Math.min(3, prev.level + 1) : prev.level;
          return { mastery: { ...s.mastery, [conceptId]: { level, rounds: prev.rounds + rounds, masteredAt: mastered ? new Date().toISOString() : prev.masteredAt } } };
        }),
    }),
    { name: "bandup-coach", storage: createJSONStorage(() => AsyncStorage) },
  ),
);
