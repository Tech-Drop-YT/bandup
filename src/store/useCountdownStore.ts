import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { hydrationGate, type PersistApi } from "@/store/hydrationGate";

const gate = hydrationGate<CountdownState>((): PersistApi => useCountdownStore.persist);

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
    { name: "bandup-countdown", version: 1, migrate: () => ({ lastSeen: {}, lastStreak: {} }), storage: gate.guard(createJSONStorage(() => AsyncStorage)), onRehydrateStorage: gate.onRehydrateStorage },
  ),
);

/** True once the saved values were read (or the read failed and defaults are used). A slow read is waited for. */
export const useCountdownHydrated = gate.useReady;
