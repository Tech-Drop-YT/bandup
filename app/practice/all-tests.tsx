import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "@/components/icons";
import { ProGate } from "@/components/ProGate";
import { MODULE_LABEL, TestRow, withSamples } from "@/components/test/TestRow";
import { MODULES, useDashboard, type Module } from "@/lib/dashboard";
import { colors, fonts } from "@/theme/tokens";

type Filter = "all" | "academic" | "general" | "weak";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "academic", label: "Academic" },
  { key: "general", label: "General" },
  { key: "weak", label: "Weak Spots" },
];
type Tab = "all" | Module;
const TABS: Tab[] = ["all", ...MODULES];

function asTab(v: string | undefined): Tab {
  return MODULES.includes(v as Module) ? (v as Module) : "all";
}
function asFilter(v: string | undefined): Filter {
  return FILTERS.some((f) => f.key === v) ? (v as Filter) : "all";
}

/** Test directory: every practice test, filtered by exam type and skill. */
export default function AllTestsScreen() {
  return (
    <ProGate>
      <AllTests />
    </ProGate>
  );
}

function AllTests() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ module?: string; filter?: string }>();
  const { tests: dbTests, weaknesses, loading, reload } = useDashboard();
  const [filter, setFilter] = useState<Filter>(asFilter(params.filter));
  const [tab, setTab] = useState<Tab>(asTab(params.module));
  const tests = useMemo(() => withSamples(dbTests), [dbTests]);

  const visible = useMemo(() => {
    let list = tab === "all" ? tests : tests.filter((t) => t.module === tab);
    if (filter === "academic") list = list.filter((t) => t.test_type !== "general");
    if (filter === "general") list = list.filter((t) => t.test_type !== "academic");
    if (filter === "weak") {
      const tags = new Set(weaknesses.map((w) => w.skill_tag));
      const modules = new Set(weaknesses.map((w) => w.module));
      list = list.filter((t) => t.skill_tags.some((s) => tags.has(s)) || modules.has(t.module));
    }
    return list;
  }, [tests, tab, filter, weaknesses]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/practice"))} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} style={styles.back}>
            <ChevronLeft size={20} color={colors.ink} />
          </Pressable>
          <Text style={styles.title} accessibilityRole="header">
            Practice Tests
          </Text>
          <Text style={styles.count}>{visible.length}</Text>
        </View>

        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = tab === t;
            return (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.tab}>
                <Text style={[styles.tabText, on && { color: colors.primary }]}>{t === "all" ? "All" : MODULE_LABEL[t]}</Text>
                <View style={[styles.tabLine, on && { backgroundColor: colors.primary }]} />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.filters}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                accessibilityRole="button"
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
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        {visible.map((t) => (
          <TestRow key={t.id} test={t} />
        ))}
        {visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No tests here yet</Text>
            <Text style={styles.small}>{filter === "weak" ? "Finish a few tests and your weak spots will show up here." : "Try another filter or skill."}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  header: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  titleRow: { height: 52, flexDirection: "row", alignItems: "center", gap: 12 },
  back: { width: 37, height: 37, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, letterSpacing: -0.24, color: colors.ink },
  count: { fontFamily: fonts.brand, fontSize: 16, color: colors.textSecondary },
  tabs: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.track },
  tab: { alignItems: "center", paddingTop: 4, gap: 8 },
  tabText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.textSecondary },
  tabLine: { height: 3, alignSelf: "stretch", borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: "transparent", marginBottom: -1 },
  filters: { flexDirection: "row", gap: 8, height: 32 },
  filter: { height: 28, paddingHorizontal: 13, borderRadius: 999, backgroundColor: colors.surface, justifyContent: "center" },
  filterText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 13, letterSpacing: -0.24 },
  list: { paddingHorizontal: 20, gap: 12 },
  empty: { alignItems: "center", gap: 6, paddingVertical: 40 },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary, textAlign: "center" },
});
