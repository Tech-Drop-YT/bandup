import { useEffect, useMemo, useState } from "react";
import { BADGES, isEarned, type Badge, type BadgeStats } from "@/lib/badges";
import { useBadgeStore, useBadgesHydrated } from "@/store/useBadgeStore";

export type BadgeRow = { badge: Badge; earned: boolean; earnedOn?: string };

/**
 * Every badge with its state for this account. Newly earned badges are recorded once the
 * numbers have loaded (`ready`), and returned in `fresh` until `acknowledge()` is called,
 * so Home can celebrate them one time.
 */
export function useBadges(userId: string | null, stats: Omit<BadgeStats, "rulesMastered">, ready: boolean) {
  const hydrated = useBadgesHydrated();
  const earnedMap = useBadgeStore((s) => (userId ? s.earned[userId] : undefined));
  const rulesMastered = useBadgeStore((s) => (userId ? (s.rulesMastered[userId] ?? 0) : 0));
  const [fresh, setFresh] = useState<Badge[]>([]);
  const full: BadgeStats = { ...stats, rulesMastered };

  const nowEarned = BADGES.filter((b) => isEarned(b, full)).map((b) => b.id);
  const key = nowEarned.join(",");

  useEffect(() => {
    if (!userId || !hydrated || !ready) return;
    const record = useBadgeStore.getState().earned[userId];
    const known = record ?? {};
    const added = nowEarned.filter((id) => !known[id]);
    if (!record) {
      // First time on this phone for this account: note what's already earned without a
      // celebration (only a brand-new First Step is worth one).
      useBadgeStore.getState().record(userId, added);
      if (added.length === 1 && added[0] === "band-check") setFresh(BADGES.filter((b) => b.id === "band-check"));
      return;
    }
    if (!added.length) return;
    useBadgeStore.getState().record(userId, added);
    setFresh((f) => [...f, ...BADGES.filter((b) => added.includes(b.id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, ready, key]);

  const rows: BadgeRow[] = useMemo(
    () =>
      BADGES.map((badge) => ({
        badge,
        earned: Boolean(earnedMap?.[badge.id]) || nowEarned.includes(badge.id),
        earnedOn: earnedMap?.[badge.id],
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [earnedMap, key],
  );

  return { rows, stats: full, fresh, acknowledge: () => setFresh([]) };
}
