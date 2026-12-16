import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

type BadgeState = {
  /** user id -> badge id -> ISO day it was earned. Badges are never taken away. */
  earned: Record<string, Record<string, string>>;
  /** user id -> Fix-it rules mastered on this phone. */
  rulesMastered: Record<string, number>;
  record: (userId: string, ids: string[]) => void;
  addRuleMastered: (userId: string | null | undefined) => void;
};

/** Milestone badges per account, kept on the phone. */
export const useBadgeStore = create<BadgeState>()(
  persist(
    (set) => ({
      earned: {},
      rulesMastered: {},
      record: (userId, ids) =>
        set((s) => {
          const mine = { ...(s.earned[userId] ?? {}) };
          const now = new Date();
          const day = `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, "0")}-${`${now.getDate()}`.padStart(2, "0")}`;
          for (const id of ids) if (!mine[id]) mine[id] = day;
          return { earned: { ...s.earned, [userId]: mine } };
        }),
      addRuleMastered: (userId) =>
        set((s) =>
          userId
            ? {
                rulesMastered: {
                  ...s.rulesMastered,
                  [userId]: (s.rulesMastered[userId] ?? 0) + 1,
                },
              }
            : s,
        ),
    }),
    {
      name: "bandup-badges",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export function useBadgesHydrated(): boolean {
  const [done, setDone] = useState(() => useBadgeStore.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const unsub = useBadgeStore.persist.onFinishHydration(() => setDone(true));
    if (useBadgeStore.persist.hasHydrated()) setDone(true);
    // If the saved state can't be read, go on with defaults rather than waiting forever.
    const t = setTimeout(() => setDone(true), 2000);
    return () => {
      unsub();
      clearTimeout(t);
    };
  }, [done]);
  return done;
}
