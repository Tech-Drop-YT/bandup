import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getSupabase } from "@/lib/supabase";
import type { RoadmapTask } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";

export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
}

/** "<userId>:<day>" (or "guest:<day>"), so two accounts on one phone never share progress. */
export function dayKeyFor(userId: string | null | undefined, day = todayKey()): string {
  return `${userId ?? "guest"}:${day}`;
}

type RoadmapState = {
  /** dayKeyFor() -> indexes (0-2) of Home path tasks finished that day. */
  done: Record<string, number[]>;
  /** dayKeyFor() -> today's personalised plan, when it couldn't be saved to Supabase. */
  plans: Record<string, RoadmapTask[]>;
  /** dayKeyFor() -> how many path nodes were done the last time Home was shown (drives the Kilo run). */
  seen: Record<string, number>;
  markDone: (index: number) => void;
  savePlan: (userId: string, day: string, tasks: RoadmapTask[]) => void;
  markSeen: (key: string, count: number) => void;
  /** dayKeyFor() keys whose plan must be rebuilt (target band, daily goal or exam date changed). */
  stale: Record<string, true>;
  /**
   * Asks Home to rebuild today's plan. Returns "now" when nothing on today's path is done yet,
   * otherwise "tomorrow" (today's half-finished plan is kept; tomorrow's uses the new settings).
   */
  requestReplan: (userId: string) => "now" | "tomorrow";
  clearStale: (key: string) => void;
};

/**
 * Home learning path progress. Kept on the phone (so a node turns blue even before the daily
 * roadmap exists in Supabase) and mirrored to daily_roadmap.completed_count when it does.
 */
export const useRoadmapStore = create<RoadmapState>()(
  persist(
    (set, get) => ({
      done: {},
      plans: {},
      seen: {},
      stale: {},
      requestReplan: (userId) => {
        const key = dayKeyFor(userId);
        if ((get().done[key] ?? []).length > 0) return "tomorrow";
        set((s) => ({ stale: { ...pick(s.stale, todayKey()), [key]: true } }));
        return "now";
      },
      clearStale: (key) =>
        set((s) => {
          const { [key]: _drop, ...rest } = s.stale;
          return { stale: rest };
        }),
      markDone: (index) => {
        const day = todayKey();
        const key = dayKeyFor(useAuthStore.getState().user?.id, day);
        const list = get().done[key] ?? [];
        // Only today's entries are kept, so the stored state never grows.
        if (!list.includes(index)) set({ done: { [key]: [...list, index].sort() } });
        const total = get().plans[key]?.length ?? 3;
        void syncRoadmap(day, (get().done[key] ?? []).length, total);
      },
      savePlan: (userId, day, tasks) => set((s) => ({ plans: { ...pick(s.plans, day), [`${userId}:${day}`]: tasks } })),
      markSeen: (key, count) => set((s) => ({ seen: { ...pick(s.seen, key.split(":")[1]), [key]: count } })),
    }),
    { name: "bandup-roadmap", storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Keeps only entries for `day`. */
function pick<T>(rec: Record<string, T>, day: string): Record<string, T> {
  return Object.fromEntries(Object.entries(rec).filter(([k]) => k.endsWith(`:${day}`)));
}

async function syncRoadmap(day: string, count: number, total: number) {
  const sb = getSupabase();
  const userId = useAuthStore.getState().user?.id;
  if (!sb || !userId) return;
  try {
    const { data } = await sb.from("daily_roadmap").select("id, completed_count").eq("user_id", userId).eq("roadmap_date", day).maybeSingle();
    if (data && Number(data.completed_count) < count) {
      await sb.from("daily_roadmap").update({ completed_count: Math.min(3, count), is_completed: count >= Math.min(3, total) }).eq("id", data.id);
    }
  } catch (e) {
    console.warn("[roadmap] sync failed", e);
  }
}
