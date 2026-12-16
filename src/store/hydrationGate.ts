import { useEffect, useState } from "react";

type PersistApi = {
  hasHydrated: () => boolean;
  onFinishHydration: (fn: () => void) => () => void;
};

/**
 * Tells screens when a persisted store has read its saved values. Ready means the read
 * finished, or it failed (then the store keeps its defaults); a slow read is waited for.
 * Pass `onRehydrateStorage` to persist() and use `useReady` in components.
 */
export type { PersistApi };
export function hydrationGate<S>(api: () => PersistApi) {
  let failed = false;
  const listeners = new Set<() => void>();
  return {
    onRehydrateStorage: (_state: S) => (_restored: S | undefined, error?: unknown) => {
      if (!error) return;
      console.warn("[store] saved state could not be read; using defaults");
      failed = true;
      listeners.forEach((l) => l());
    },
    useReady(): boolean {
      const [done, setDone] = useState(() => failed || api().hasHydrated());
      useEffect(() => {
        if (done) return;
        const ready = () => setDone(true);
        const unsub = api().onFinishHydration(ready);
        listeners.add(ready);
        if (failed || api().hasHydrated()) ready();
        return () => {
          unsub();
          listeners.delete(ready);
        };
      }, [done]);
      return done;
    },
  };
}
