import { useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { Button } from "@/components/Button";
import { ExaminerPrompt } from "@/components/cast/ExaminerPrompt";
import { openDrill } from "@/components/drill/FixItCard";
import { ProGate } from "@/components/ProGate";
import { ChevronLeft } from "@/components/icons";
import { openTest } from "@/components/test/TestRow";
import { firstSample } from "@/content/practiceTests";
import { useDashboard } from "@/lib/dashboard";
import { daysToExam } from "@/lib/personalize";
import { MODULE_NAME, buildWeeklyReport, liveStreak } from "@/lib/weeklyReport";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

/** Kilo's weekly report: this week vs last week, what moved, and next week's one focus. */
export default function WeeklyReportRoute() {
  return (
    <ProGate>
      <WeeklyReportScreen />
    </ProGate>
  );
}

function WeeklyReportScreen() {
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((s) => s.profile);
  const local = useOnboardingStore();
  const { attempts, mocks, weaknesses, loading } = useDashboard();
  const target = profile?.target_band != null ? Number(profile.target_band) : local.targetBand;
  const examDate = profile ? profile.exam_date : local.examPreset === "unbooked" ? null : local.examDate;
  const streak = liveStreak(profile?.streak_count ?? 0, profile?.last_active_date);

  const report = useMemo(
    () =>
      buildWeeklyReport({
        attempts,
        mocks,
        weaknesses,
        daysLeft: daysToExam(examDate),
        target,
      }),
    [attempts, mocks, weaknesses, examDate, target],
  );
  const back = () => (router.canGoBack() ? router.back() : router.replace("/progress"));

  const focus = report.focus;
  const startFocus = () => {
    if (focus.action === "drill") openDrill({ source: "progress", tag: focus.tag, module: focus.module });
    else if (focus.action === "mock") router.push("/mock-exam/session");
    else if (focus.action === "review") router.push("/practice/vault");
    else if (focus.action === "test" && focus.module) openTest(focus.module, firstSample(focus.module).id);
    else router.navigate("/practice");
  };
  const cta =
    focus.action === "drill"
      ? "Start a Fix-it lesson"
      : focus.action === "mock"
        ? "Start a full mock"
        : focus.action === "review"
          ? "Review my saved mistakes"
        : focus.action === "test"
          ? `Practise ${focus.module ? MODULE_NAME[focus.module] : ""}`
          : "Find a test";

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} style={styles.back}>
          <ChevronLeft size={20} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} accessibilityRole="header">
            Your week with Kilo
          </Text>
          <Text style={styles.small}>{report.range}</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} />
      ) : (
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
          <ExaminerPrompt prompt={report.headline} mood={report.mood} againLabel="Hear Kilo again" />

          {/* The week at a glance */}
          <Card>
            <Text style={styles.kicker}>THIS WEEK</Text>
            <View style={styles.days}>
              {report.days.map((d, i) => (
                <View key={i} style={styles.day} accessible accessibilityLabel={`${d.name}${d.isToday ? " (today)" : ""}: ${d.active ? "practised" : "no practice"}`}>
                  <View style={[styles.dayDot, d.active && styles.dayOn, d.isToday && !d.active && styles.dayToday]}>
                    {d.active ? (
                      <Svg width={14} height={14} viewBox="0 0 24 24">
                        <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={colors.white} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      </Svg>
                    ) : null}
                  </View>
                  <Text style={[styles.dayLabel, d.isToday && { color: colors.ink }]}>{d.label}</Text>
                </View>
              ))}
            </View>
            <View style={styles.stats}>
              <Stat value={`${report.activeDays}/7`} label="days practised" />
              <Stat value={`${report.tests}`} label={report.tests === 1 ? "test" : "tests"} sub={report.testsBefore ? `${report.testsBefore} last week` : undefined} />
              <Stat value={`${streak}`} label="day streak" />
            </View>
          </Card>

          {/* Skills: this week vs before */}
          <Card>
            <Text style={styles.kicker}>BAND BY SKILL</Text>
            {report.skills.map((s) => {
              const d = s.now != null && s.before != null ? s.now - s.before : null;
              return (
                <View
                  key={s.module}
                  style={styles.skill}
                  accessible
                  accessibilityLabel={`${MODULE_NAME[s.module]}: ${s.now != null ? `Band ${s.now.toFixed(1)} this week` : "no test this week"}${d ? `, ${d > 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)}` : ""}`}
                >
                  <Text style={styles.skillName}>{MODULE_NAME[s.module]}</Text>
                  <Text style={styles.skillBefore}>{s.before != null ? s.before.toFixed(1) : "–"}</Text>
                  <Svg width={16} height={16} viewBox="0 0 24 24">
                    <Path d="M5 12h12m-5-5 5 5-5 5" stroke={colors.textSubtle} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </Svg>
                  <Text style={[styles.skillNow, s.now == null && { color: colors.textSubtle }]}>{s.now != null ? s.now.toFixed(1) : "–"}</Text>
                  <View style={[styles.deltaPill, d != null && d > 0 && styles.up, d != null && d < 0 && styles.down]}>
                    <Text style={[styles.deltaText, d != null && d > 0 && { color: colors.successDeep }, d != null && d < 0 && { color: colors.errorDeep }]}>
                      {d == null ? (s.now == null ? "no test" : "new") : d === 0 ? "same" : `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}`}
                    </Text>
                  </View>
                </View>
              );
            })}
            <Text style={styles.note}>Last week (or your latest band before it) → this week&apos;s average.</Text>
          </Card>

          {report.improved.length ? <ListCard title="What improved" tone="up" items={report.improved} /> : null}
          {report.slipped.length ? <ListCard title="What slipped" tone="down" items={report.slipped} /> : null}

          {/* Next week */}
          <View style={styles.focus}>
            <Text style={[styles.kicker, { color: colors.white }]}>NEXT WEEK&apos;S FOCUS</Text>
            <Text style={styles.focusTitle}>{focus.title}</Text>
            <Text style={styles.focusWhy}>{focus.why}</Text>
            <View style={{ marginTop: 6 }}>
              <Button label={cta} variant="secondary" onPress={startFocus} />
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.cardLip}>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Stat({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

function ListCard({ title, tone, items }: { title: string; tone: "up" | "down"; items: string[] }) {
  const color = tone === "up" ? colors.success : colors.error;
  return (
    <Card>
      <Text style={styles.listTitle}>{title}</Text>
      {items.map((t) => (
        <View key={t} style={styles.listRow}>
          <View style={[styles.bullet, { backgroundColor: color }]} />
          <Text style={styles.listText}>{t}</Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  small: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  body: { paddingHorizontal: 20, gap: 14, paddingTop: 4 },

  cardLip: {
    borderRadius: 20,
    backgroundColor: colors.track,
    paddingBottom: 3,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.track,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
  },
  kicker: {
    fontFamily: fonts.heading,
    fontSize: 12,
    letterSpacing: 1,
    color: colors.textSubtle,
  },

  days: { flexDirection: "row", justifyContent: "space-between" },
  day: { alignItems: "center", gap: 6 },
  dayDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  dayOn: { backgroundColor: colors.primary },
  dayToday: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  dayLabel: {
    fontFamily: fonts.heading,
    fontSize: 12,
    color: colors.textSubtle,
  },
  stats: { flexDirection: "row", gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: colors.sheet,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statValue: {
    fontFamily: fonts.brand,
    fontSize: 22,
    lineHeight: 26,
    color: colors.ink,
  },
  statLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.textSecondary,
  },
  statSub: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textSubtle,
    marginTop: 2,
  },

  skill: { flexDirection: "row", alignItems: "center", gap: 8 },
  skillName: {
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: 15,
    color: colors.ink,
  },
  skillBefore: {
    width: 30,
    textAlign: "right",
    fontFamily: fonts.brand,
    fontSize: 16,
    color: colors.textSubtle,
  },
  skillNow: {
    width: 30,
    fontFamily: fonts.brand,
    fontSize: 18,
    color: colors.ink,
  },
  deltaPill: {
    minWidth: 58,
    alignItems: "center",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: colors.chip,
  },
  up: { backgroundColor: colors.successTint },
  down: { backgroundColor: colors.errorTint },
  deltaText: { fontFamily: fonts.heading, fontSize: 12, color: colors.chipInk },
  note: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSubtle,
  },

  listTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.ink },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  bullet: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  listText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textBody,
  },

  focus: {
    borderRadius: 24,
    backgroundColor: colors.primary,
    padding: 18,
    gap: 6,
  },
  focusTitle: {
    fontFamily: fonts.heading,
    fontSize: 22,
    lineHeight: 28,
    color: colors.white,
  },
  focusWhy: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.primaryTint,
  },
});
