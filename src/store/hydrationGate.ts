import { useEffect, useState } from "react";
import type { PersistStorage } from "zustand/middleware";

export type PersistApi = {
  hasHydrated: () => boolean;
  onFinishHydration: (fn: () => void) => () => void;
};

/**
 * Tells screens when a persisted store has read its saved values. Ready means the read
 * finished, or it failed (then the store keeps its defaults); a slow read is waited for.
 * After a failed read nothing is written back, so saved values are never replaced by defaults.
 * Pass `onRehydrateStorage` and `guard(storage)` to persist(), and use `useReady` in components.
 */
export function hydrationGate<S>(api: () => PersistApi) {
  let failed = false;
  const listeners = new Set<() => void>();
  return {
    // persist calls this with the restored state on success, or with no state and the rejection reason on failure.
    onRehydrateStorage: (_state: S) => (restored: S | undefined, error?: unknown) => {
      if (restored !== undefined && error === undefined) return;
      console.warn("[store] saved state could not be read; using defaults");
      failed = true;
      listeners.forEach((l) => l());
    },
    guard<T>(storage: PersistStorage<T> | undefined): PersistStorage<T> | undefined {
      if (!storage) return storage;
      return {
        ...storage,
        setItem: (name, value) => (failed ? undefined : storage.setItem(name, value)),
      };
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
