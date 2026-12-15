import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DiagnosticPicks } from "@/content/diagnostic";

/** How often and when a piece of content was last shown. `t` is a ms timestamp. */
export type SeenEntry = { n: number; t: number };

type SeenState = {
  /** "diag:<set id>", "test:<test id>" -> times seen. Merged with the account's copy when signed in. */
  seen: Record<string, SeenEntry>;
  /** Listening recordings: test id -> attempts so far, so each attempt gets the next accent. */
  turns: Record<string, number>;
  /** The Quick Band Check sets chosen for the next attempt (kept until each stage is done). */
  plan: Partial<DiagnosticPicks>;

  markSeen: (keys: string[]) => void;
  merge: (remote: Record<string, SeenEntry>) => void;
  /** Returns this test's attempt number (0, 1, 2...) and counts the attempt. */
  nextTurn: (id: string) => number;
  setPlan: (plan: Partial<DiagnosticPicks>) => void;
};

export const useSeenStore = create<SeenState>()(
  persist(
    (set, get) => ({
      seen: {},
      turns: {},
      plan: {},
      markSeen: (keys) =>
        set((s) => {
          const seen = { ...s.seen };
          const now = Date.now();
          for (const k of keys) seen[k] = { n: (seen[k]?.n ?? 0) + 1, t: now };
          return { seen };
        }),
      merge: (remote) =>
        set((s) => {
          const seen = { ...s.seen };
          for (const [k, r] of Object.entries(remote)) {
            const l = seen[k];
            seen[k] = l ? { n: Math.max(l.n, r.n), t: Math.max(l.t, r.t) } : r;
          }
          return { seen };
        }),
      nextTurn: (id) => {
        const n = get().turns[id] ?? 0;
        set((s) => ({ turns: { ...s.turns, [id]: n + 1 } }));
        return n;
      },
      setPlan: (plan) => set({ plan }),
    }),
    { name: "bandup-seen", storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** True once the saved history has loaded from the phone (pick content only after this). */
export function useSeenHydrated(): boolean {
  const [done, setDone] = useState(() => useSeenStore.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const off = useSeenStore.persist.onFinishHydration(() => setDone(true));
    if (useSeenStore.persist.hasHydrated()) setDone(true);
    return off;
  }, [done]);
  return done;
}
