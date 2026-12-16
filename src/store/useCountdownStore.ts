import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

type CountdownState = {
  /** "<examDate>" -> days left the last time Home showed it (drives the daily tick-down). */
  lastSeen: Record<string, number>;
  setSeen: (examDate: string, days: number) => void;
  /** Streak the last time Home celebrated it. */
  lastStreak: number;
  setLastStreak: (n: number) => void;
};

export const useCountdownStore = create<CountdownState>()(
  persist(
    (set) => ({
      lastSeen: {},
      setSeen: (examDate, days) => set({ lastSeen: { [examDate]: days } }),
      lastStreak: 0,
      setLastStreak: (lastStreak) => set({ lastStreak }),
    }),
    { name: "bandup-countdown", storage: createJSONStorage(() => AsyncStorage) },
  ),
);
