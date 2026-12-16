import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

type CountdownState = {
  /** "<examDate>" -> days left the last time Home showed it (drives the daily tick-down). */
  lastSeen: Record<string, number>;
  setSeen: (examDate: string, days: number) => void;
  /** userId -> streak Home last saw (drives the streak toast). */
  lastStreak: Record<string, number>;
  setLastStreak: (userId: string, n: number) => void;
};

export const useCountdownStore = create<CountdownState>()(
  persist(
    (set) => ({
      lastSeen: {},
      setSeen: (examDate, days) => set({ lastSeen: { [examDate]: days } }),
      lastStreak: {},
      setLastStreak: (userId, n) => set((s) => ({ lastStreak: { ...s.lastStreak, [userId]: n } })),
    }),
    { name: "bandup-countdown", version: 1, migrate: () => ({ lastSeen: {}, lastStreak: {} }), storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** True once the saved values have been read from the phone (so the daily tick compares with the real last value). */
export function useCountdownHydrated(): boolean {
  const [done, setDone] = useState(() => useCountdownStore.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const unsub = useCountdownStore.persist.onFinishHydration(() => setDone(true));
    if (useCountdownStore.persist.hasHydrated()) setDone(true);
    // If the saved state can't be read, go on with defaults rather than waiting forever.
    const t = setTimeout(() => setDone(true), 2000);
    return () => {
      unsub();
      clearTimeout(t);
    };
  }, [done]);
  return done;
}
