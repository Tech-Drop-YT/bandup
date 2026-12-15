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
  /** Keys seen while signed out: uploaded to the next account that signs in on this phone. */
  pending: Record<string, true>;
  /** Listening recordings: test id -> attempts so far, so each attempt gets the next accent. */
  turns: Record<string, number>;
  /** The Quick Band Check sets chosen for the next attempt (kept until each stage is done). */
  plan: Partial<DiagnosticPicks>;

  markSeen: (keys: string[], signedOut?: boolean) => void;
  clearPending: (keys: string[]) => void;
  /** Queues keys for the next account sync (an upload that failed). */
  addPending: (keys: string[]) => void;
  merge: (remote: Record<string, SeenEntry>) => void;
  /** Returns this test's attempt number (0, 1, 2...) and counts the attempt. */
  nextTurn: (id: string) => number;
  setPlan: (plan: Partial<DiagnosticPicks>) => void;
};

export const useSeenStore = create<SeenState>()(
  persist(
    (set, get) => ({
      seen: {},
      pending: {},
      turns: {},
      plan: {},
      markSeen: (keys, signedOut = false) =>
        set((s) => {
          const seen = { ...s.seen };
          const pending = signedOut ? { ...s.pending } : s.pending;
          const now = Date.now();
          for (const k of keys) {
            seen[k] = { n: (seen[k]?.n ?? 0) + 1, t: now };
            if (signedOut) pending[k] = true;
          }
          return { seen, pending };
        }),
      addPending: (keys) =>
        set((s) => {
          const pending = { ...s.pending };
          for (const k of keys) pending[k] = true;
          return { pending };
        }),
      clearPending: (keys) =>
        set((s) => {
          const pending = { ...s.pending };
          for (const k of keys) delete pending[k];
          return { pending };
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
    {
      name: "bandup-seen",
      storage: createJSONStorage(() => AsyncStorage),
      // Storage can answer after useSeenHydrated gave up waiting: combine, so nothing seen since is lost.
      merge: (stored, current) => {
        const p = (stored ?? {}) as Partial<SeenState>;
        const seen = { ...(p.seen ?? {}) };
        for (const [k, c] of Object.entries(current.seen)) {
          const o = seen[k];
          seen[k] = o ? { n: Math.max(o.n, c.n), t: Math.max(o.t, c.t) } : c;
        }
        const turns = { ...(p.turns ?? {}) };
        for (const [k, n] of Object.entries(current.turns)) turns[k] = Math.max(turns[k] ?? 0, n);
        return {
          ...current,
          seen,
          turns,
          pending: { ...(p.pending ?? {}), ...current.pending },
          plan: { ...(p.plan ?? {}), ...current.plan },
        };
      },
    },
  ),
);

/**
 * True once the saved history has loaded from the phone (pick content only after this). If
 * storage never answers (unreadable data), it goes ahead after 2 s with what it has, so the
 * Quick Band Check can always start.
 */
export function useSeenHydrated(): boolean {
  const [done, setDone] = useState(() => useSeenStore.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const off = useSeenStore.persist.onFinishHydration(() => setDone(true));
    if (useSeenStore.persist.hasHydrated()) setDone(true);
    const t = setTimeout(() => {
      console.warn("[seen] history didn't load in time; picking without it");
      setDone(true);
    }, 2000);
    return () => {
      off();
      clearTimeout(t);
    };
  }, [done]);
  return done;
}
