import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Medal } from "@/components/badges/Medal";
import { Tap } from "@/components/Tap";
import { progressText, type BadgeStats } from "@/lib/badges";
import type { BadgeRow } from "@/lib/useBadges";
import { fromIsoDate } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

/** Profile badge shelf: earned medals first, locked ones grey with what's left to do. */
export function BadgeGrid({ rows, stats }: { rows: BadgeRow[]; stats: BadgeStats }) {
  const sorted = [...rows.filter((r) => r.earned), ...rows.filter((r) => !r.earned)];
  const [picked, setPicked] = useState<string | null>(null);
  const sel = sorted.find((r) => r.badge.id === picked);
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.grid}>
        {sorted.map(({ badge, earned }) => (
          <View key={badge.id} style={styles.slot}>
            <Tap
              onPress={() => setPicked(picked === badge.id ? null : badge.id)}
              style={[styles.cell, picked === badge.id && styles.cellOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: picked === badge.id }}
              accessibilityLabel={`${badge.title}. ${earned ? "Earned" : `Locked. ${badge.how}. ${progressText(badge, stats)}`}`}
            >
              <Medal tone={badge.tone} glyph={badge.glyph} size={56} locked={!earned} />
              <Text style={[styles.name, !earned && { color: colors.textSubtle }]} numberOfLines={1}>
                {badge.title}
              </Text>
            </Tap>
          </View>
        ))}
      </View>
      {sel ? (
        <View style={styles.detail}>
          <Text style={styles.detailTitle}>{sel.badge.title}</Text>
          <Text style={styles.detailBody}>
            {sel.earned ? (sel.earnedOn ? `Earned ${formatDay(sel.earnedOn)}. ${sel.badge.cheer}` : sel.badge.cheer) : `${sel.badge.how}. ${progressText(sel.badge, stats)}.`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function formatDay(iso: string): string {
  return fromIsoDate(iso).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 6 },
  slot: { width: "25%" },
  cell: { alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: 16 },
  cellOn: { backgroundColor: colors.chip },
  name: {
    fontFamily: fonts.heading,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ink,
    textAlign: "center",
  },
  detail: {
    backgroundColor: colors.chip,
    borderRadius: 16,
    padding: 12,
    gap: 2,
  },
  detailTitle: { fontFamily: fonts.heading, fontSize: 14, color: colors.ink },
  detailBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
});
