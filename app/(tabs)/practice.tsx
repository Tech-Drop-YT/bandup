import { useMemo, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { CoverImage } from "@/components/CoverImage";
import { PRACTICE_ICONS } from "@/components/tabs/tabIcons";
import { humanizeTag, useDashboard, type Module, type PracticeTest } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";
import { colors, fonts } from "@/theme/tokens";

type Filter = "all" | "academic" | "general" | "weak";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "academic", label: "Academic" },
  { key: "general", label: "General" },
  { key: "weak", label: "Weak Spots" },
];

const MODULE_LABEL: Record<Module, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
const ROW_TILE: Record<Module, { bg: string; icon: string }> = {
  reading: { bg: "#D1FAE5", icon: PRACTICE_ICONS.rowBook },
  listening: { bg: "#E0ECFF", icon: PRACTICE_ICONS.rowHead },
  writing: { bg: "#FEF3C7", icon: PRACTICE_ICONS.rowPen },
  speaking: { bg: "#EDE9FE", icon: PRACTICE_ICONS.rowMic },
};
const DIFFICULTY: Record<PracticeTest["difficulty"], { label: string; bg: string; fg: string }> = {
  easy: { label: "Easy", bg: "#D1FAE5", fg: "#047857" },
  medium: { label: "Medium", bg: "#BAE6FD", fg: "#075985" },
  hard: { label: "Hard", bg: "#FAD5A8", fg: "#0C0500" },
};

/** Shown while tests_bank has no published rows (same items as the Figma frame). */
const SAMPLE_TESTS: PracticeTest[] = [
  { id: "s1", module: "reading", title: "Urban Microclimates", difficulty: "medium", test_type: "academic", questionCount: 5, skill_tags: [] },
  { id: "s2", module: "reading", title: "Autonomous Ocean Gliders", difficulty: "hard", test_type: "academic", questionCount: 4, skill_tags: [] },
  { id: "s3", module: "reading", title: "City Library Membership", difficulty: "easy", test_type: "general", questionCount: 3, skill_tags: [] },
  { id: "s4", module: "listening", title: "Riverside Wing Tour", difficulty: "medium", test_type: "academic", questionCount: 4, skill_tags: [] },
];

/** Figma Practice Hub (1:2389). */
export default function PracticeTab() {
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((s) => s.profile);
  const { tests: dbTests, weaknesses, vaultCount, loading, reload } = useDashboard();
  const [filter, setFilter] = useState<Filter>("all");

  const credits = profile?.speaking_credits ?? 0;
  const tests = dbTests.length ? dbTests : SAMPLE_TESTS;
  const count = (m: Module) => tests.filter((t) => t.module === m).length;

  const visible = useMemo(() => {
    if (filter === "academic") return tests.filter((t) => t.test_type !== "general");
    if (filter === "general") return tests.filter((t) => t.test_type !== "academic");
    if (filter === "weak") {
      const tags = new Set(weaknesses.map((w) => w.skill_tag));
      const modules = new Set(weaknesses.map((w) => w.module));
      return tests.filter((t) => t.skill_tags.some((s) => tags.has(s)) || modules.has(t.module));
    }
    return tests;
  }, [filter, tests, weaknesses]);

  const skills: { module: Module; photo: ImageSourcePropType; photoHeight: number; chip: string; chipBg: string; chipFg: string; sub: string }[] = [
    { module: "listening", photo: require("../../assets/images/practice-listening.jpg"), photoHeight: 101, chip: plural(count("listening"), "test"), chipBg: "#E0ECFF", chipFg: "#2F6BFF", sub: "UK, US & AU audio" },
    { module: "reading", photo: require("../../assets/images/practice-reading.jpg"), photoHeight: 76, chip: plural(count("reading"), "text"), chipBg: "#D1FAE5", chipFg: "#047857", sub: "T/F/NG & passages" },
    { module: "writing", photo: require("../../assets/images/practice-writing.jpg"), photoHeight: 76, chip: "AI Band 8", chipBg: "#FEF3C7", chipFg: "#B45309", sub: "Task 1 & 2 feedback" },
    { module: "speaking", photo: require("../../assets/images/practice-speaking.jpg"), photoHeight: 76, chip: `${credits} left`, chipBg: "#EDE9FE", chipFg: "#6D28D9", sub: "3-part mock call" },
  ];

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">
            Practice Hub
          </Text>
          <View style={styles.credits} accessible accessibilityLabel={`${credits} AI credits`}>
            <SvgXml xml={PRACTICE_ICONS.credit} width={13} height={13} />
            <Text style={styles.creditsText}>{credits} AI {credits === 1 ? "Credit" : "Credits"}</Text>
          </View>
        </View>
        <View style={styles.filters}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.filter, on && { backgroundColor: colors.inkDeep }]}
              >
                <Text style={[styles.filterText, { color: on ? "#FFFFFF" : colors.chipInk }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        {/* Full Timed Mock Exam */}
        <View style={styles.mock}>
          <View style={styles.mockTop}>
            <Image source={require("../../assets/images/practice-hero-student.jpg")} style={styles.mockPhoto} resizeMode="cover" />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.cardTitle}>Full Timed Mock Exam</Text>
              <Text style={styles.small}>All 4 skills timed + combined Band score report</Text>
            </View>
          </View>
          <View style={styles.included}>
            {[
              { icon: PRACTICE_ICONS.incListen, label: "Listen" },
              { icon: PRACTICE_ICONS.incRead, label: "Read" },
              { icon: PRACTICE_ICONS.incSpeak, label: "Speak" },
              { icon: PRACTICE_ICONS.incWrite, label: "Write" },
            ].map((i) => (
              <View key={i.label} style={styles.includedItem}>
                <SvgXml xml={i.icon} width={11} height={11} />
                <Text style={[styles.small, { color: colors.textBody }]}>{i.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.section}>Practice by skill</Text>

        <View style={styles.grid}>
          {skills.map((s) => (
            <View key={s.module} style={styles.skillCard}>
              <View style={{ height: s.photoHeight, overflow: "hidden" }}>
                <CoverImage source={s.photo} />
              </View>
              <View style={styles.skillText}>
                <View style={styles.skillTitleRow}>
                  <Text style={styles.cardTitle}>{MODULE_LABEL[s.module]}</Text>
                  <View style={[styles.pill, { backgroundColor: s.chipBg, paddingHorizontal: 7 }]}>
                    <Text style={[styles.pillText, { color: s.chipFg }]}>{s.chip}</Text>
                  </View>
                </View>
                <Text style={styles.small}>{s.sub}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.pair}>
          <View style={styles.mini}>
            <Text style={styles.miniTitle}>Mistake Vault</Text>
            <Text style={styles.small}>{vaultCount} flagged · Vocab cards</Text>
          </View>
          <View style={styles.mini}>
            <Text style={styles.miniTitle}>Practice Tests</Text>
            <Text style={[styles.small, { color: colors.primary }]}>Browse all {plural(tests.length, "drill")} ›</Text>
          </View>
        </View>

        <Text style={styles.section}>Recommended for you</Text>

        <View style={{ gap: 12 }}>
          {visible.map((t) => (
            <View key={t.id} style={styles.testRow} accessible accessibilityLabel={`${t.title}. ${DIFFICULTY[t.difficulty].label}. ${MODULE_LABEL[t.module]}, ${t.questionCount} questions`}>
              <View style={[styles.tile, { backgroundColor: ROW_TILE[t.module].bg }]}>
                <SvgXml xml={ROW_TILE[t.module].icon} width={20} height={20} />
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {t.title}
                </Text>
                <View style={styles.metaRow}>
                  <View style={[styles.pill, { backgroundColor: DIFFICULTY[t.difficulty].bg }]}>
                    <Text style={[styles.pillText, { color: DIFFICULTY[t.difficulty].fg }]}>{DIFFICULTY[t.difficulty].label}</Text>
                  </View>
                  <Text style={styles.small} numberOfLines={1}>
                    {t.test_type === "general" ? "General" : "Academic"} · {MODULE_LABEL[t.module]} · {t.questionCount} Qs
                  </Text>
                </View>
              </View>
              <SvgXml xml={PRACTICE_ICONS.chevron} width={16} height={16} />
            </View>
          ))}
          {visible.length === 0 ? <Text style={[styles.small, { textAlign: "center", paddingVertical: 12 }]}>No drills match this filter yet.</Text> : null}

          <View style={styles.vault}>
            <View style={styles.vaultTile}>
              <SvgXml xml={PRACTICE_ICONS.vault} width={16} height={16} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={styles.miniTitle}>Mistake & Vocab Vault</Text>
              <Text style={styles.small} numberOfLines={1}>
                {weaknesses[0] ? `Top weak spot: ${humanizeTag(weaknesses[0].skill_tag)}` : "Auto-collected grammar & Band 8 flashcards"}
              </Text>
            </View>
            <SvgXml xml={PRACTICE_ICONS.chevron} width={16} height={16} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  header: { paddingHorizontal: 20, paddingBottom: 10, gap: 6 },
  titleRow: { height: 36, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, letterSpacing: -0.24, color: colors.ink },
  credits: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.track, backgroundColor: colors.surface },
  creditsText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 13, letterSpacing: -0.24, color: colors.ink },
  filters: { flexDirection: "row", gap: 8, height: 32 },
  filter: { height: 28, paddingHorizontal: 13, borderRadius: 999, backgroundColor: colors.surface, justifyContent: "center" },
  filterText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 13, letterSpacing: -0.24 },

  content: { paddingHorizontal: 20, paddingBottom: 120, gap: 14 },
  mock: { backgroundColor: colors.surface, borderRadius: 20, padding: 14, gap: 10 },
  mockTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  mockPhoto: { width: 62, height: 59, borderRadius: 14 },
  included: { backgroundColor: colors.sheet, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10, flexDirection: "row", flexWrap: "wrap", rowGap: 9 },
  includedItem: { width: "50%", flexDirection: "row", alignItems: "center", gap: 6 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, letterSpacing: -0.24, color: colors.textSecondary },
  section: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.inkDeep },

  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 9 },
  skillCard: { width: "47.4%", flexGrow: 1, height: 153, borderRadius: 18, backgroundColor: colors.surface, overflow: "hidden" },
  skillText: { paddingTop: 8, paddingRight: 10, paddingBottom: 8, paddingLeft: 12, gap: 2 },
  skillTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 },
  pill: { borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  pillText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 12, letterSpacing: -0.24 },

  pair: { flexDirection: "row", gap: 12 },
  mini: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 10, paddingRight: 12, paddingLeft: 14, gap: 3 },
  miniTitle: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.ink },

  testRow: { minHeight: 80, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 18, paddingVertical: 13, paddingHorizontal: 14 },
  tile: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  vault: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.track, paddingVertical: 10, paddingHorizontal: 14 },
  vaultTile: { width: 34, height: 34, borderRadius: 10, backgroundColor: "#E0E7FF", alignItems: "center", justifyContent: "center" },
});

/** "1 test", "12 tests". */
function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
