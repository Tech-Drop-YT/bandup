import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";

export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
}

type RoadmapState = {
  /** Day -> indexes (0-2) of Home path tasks finished that day. */
  done: Record<string, number[]>;
  markDone: (index: number) => void;
};

/**
 * Home learning path progress. Kept on the phone (so a node turns blue even before the daily
 * roadmap exists in Supabase) and mirrored to daily_roadmap.completed_count when it does.
 */
export const useRoadmapStore = create<RoadmapState>()(
  persist(
    (set, get) => ({
      done: {},
      markDone: (index) => {
        const day = todayKey();
        const list = get().done[day] ?? [];
        if (!list.includes(index)) set({ done: { [day]: [...list, index].sort() } });
        void syncRoadmap(day, (get().done[day] ?? []).length);
      },
    }),
    { name: "bandup-roadmap", storage: createJSONStorage(() => AsyncStorage) },
  ),
);

async function syncRoadmap(day: string, count: number) {
  const sb = getSupabase();
  const userId = useAuthStore.getState().user?.id;
  if (!sb || !userId) return;
  try {
    const { data } = await sb.from("daily_roadmap").select("id, completed_count").eq("user_id", userId).eq("roadmap_date", day).maybeSingle();
    if (data && Number(data.completed_count) < count) {
      await sb.from("daily_roadmap").update({ completed_count: Math.min(3, count), is_completed: count >= 3 }).eq("id", data.id);
    }
  } catch (e) {
    console.warn("[roadmap] sync failed", e);
  }
}
