import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { SvgXml } from "react-native-svg";
import { Tap } from "@/components/Tap";
import { PRACTICE_ICONS } from "@/components/tabs/tabIcons";
import { MODULES, type Module, type PracticeTest } from "@/lib/dashboard";
import { SAMPLE_TESTS } from "@/content/practiceTests";
import { colors, fonts } from "@/theme/tokens";

export const MODULE_LABEL: Record<Module, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
export const ROW_TILE: Record<Module, { bg: string; icon: string }> = {
  reading: { bg: "#D1FAE5", icon: PRACTICE_ICONS.rowBook },
  listening: { bg: "#E0ECFF", icon: PRACTICE_ICONS.rowHead },
  writing: { bg: "#FEF3C7", icon: PRACTICE_ICONS.rowPen },
  speaking: { bg: "#EDE9FE", icon: PRACTICE_ICONS.rowMic },
};
export const DIFFICULTY: Record<PracticeTest["difficulty"], { label: string; bg: string; fg: string }> = {
  easy: { label: "Easy", bg: "#D1FAE5", fg: "#047857" },
  medium: { label: "Medium", bg: "#BAE6FD", fg: "#075985" },
  hard: { label: "Hard", bg: "#FAD5A8", fg: "#0C0500" },
};

/** tests_bank rows, with the sample tests filling any module the bank has nothing for yet. */
export function withSamples(dbTests: PracticeTest[]): PracticeTest[] {
  return MODULES.flatMap((m) => {
    const rows = dbTests.filter((t) => t.module === m);
    return rows.length ? rows : SAMPLE_TESTS.filter((t) => t.module === m);
  });
}

/** Opens the right practice flow for a test. `roadmap` = Home path task index to mark done. */
export function openTest(module: Module, id: string, roadmap?: number) {
  const params = roadmap != null ? { id, roadmap: String(roadmap) } : { id };
  if (module === "listening") router.push({ pathname: "/test/listening/[id]", params });
  else if (module === "reading") router.push({ pathname: "/test/reading/[id]", params });
  else if (module === "writing") router.push({ pathname: "/test/writing/[id]", params });
  else router.push({ pathname: "/test/speaking/[id]", params });
}

function meta(t: PracticeTest): string {
  const type = t.test_type === "general" ? "General" : t.test_type === "both" ? "Academic & General" : "Academic";
  const size = t.module === "writing" || t.module === "speaking" ? (t.module === "speaking" ? "3 parts" : "1 task") : `${t.questionCount} Qs`;
  return `${type} · ${MODULE_LABEL[t.module]} · ${size}`;
}

/** Figma Practice Hub test row (white 18px card, tinted icon tile, difficulty pill). */
export function TestRow({ test: t, onPress }: { test: PracticeTest; onPress?: () => void }) {
  const d = DIFFICULTY[t.difficulty];
  return (
    <Tap
      onPress={onPress ?? (() => openTest(t.module, t.id))}
      accessibilityRole="button"
      accessibilityLabel={`${t.title}. ${d.label}. ${meta(t)}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.92 : 1 }]}
    >
      <View style={[styles.tile, { backgroundColor: ROW_TILE[t.module].bg }]}>
        <SvgXml xml={ROW_TILE[t.module].icon} width={20} height={20} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={styles.title} numberOfLines={1}>
          {t.title}
        </Text>
        <View style={styles.metaRow}>
          <View style={[styles.pill, { backgroundColor: d.bg }]}>
            <Text style={[styles.pillText, { color: d.fg }]}>{d.label}</Text>
          </View>
          <Text style={styles.small} numberOfLines={1}>
            {meta(t)}
          </Text>
        </View>
      </View>
      <SvgXml xml={PRACTICE_ICONS.chevron} width={16} height={16} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 80, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 18, paddingVertical: 13, paddingHorizontal: 14 },
  tile: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pill: { borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  pillText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 12, letterSpacing: -0.24 },
  small: { flexShrink: 1, fontFamily: fonts.body, fontSize: 12, lineHeight: 16, letterSpacing: -0.24, color: colors.textSecondary },
});
