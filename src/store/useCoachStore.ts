import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

const SEEN_MAX = 400;

type CoachState = {
  /** user id (or "guest") -> practice item keys seen recently, newest last, so lessons don't repeat items. */
  seen: Record<string, string[]>;
  markSeen: (userId: string | null, keys: string[]) => void;
};

/** Coach-lesson memory on the phone, kept per account: which practice items were shown recently. */
export const useCoachStore = create<CoachState>()(
  persist(
    (set) => ({
      seen: {},
      markSeen: (userId, keys) =>
        set((s) => {
          const id = userId ?? "guest";
          const list = s.seen[id] ?? [];
          const fresh = keys.filter((k) => k && !list.includes(k));
          return fresh.length ? { seen: { ...s.seen, [id]: [...list, ...fresh].slice(-SEEN_MAX) } } : s;
        }),
    }),
    // v2: history keyed by account (v1 was one shared list).
    { name: "bandup-coach", version: 2, migrate: () => ({ seen: {} }), storage: createJSONStorage(() => AsyncStorage) },
  ),
);
