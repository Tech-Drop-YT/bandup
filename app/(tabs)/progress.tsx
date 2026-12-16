import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import { SvgXml } from "react-native-svg";
import { PROGRESS_ICONS, tint } from "@/components/tabs/tabIcons";
import { bandTrend, humanizeTag, latestBands, MODULES, useDashboard, type Attempt, type Module, type TrendPoint, type TrendRange } from "@/lib/dashboard";
import { useAuthStore } from "@/store/useAuthStore";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { openDrill } from "@/components/drill/FixItCard";
import { KiloSays } from "@/components/cast/KiloSays";
import { Critter } from "@/components/cast/Critter";
import { Tap } from "@/components/Tap";
import { colors, fonts } from "@/theme/tokens";

const RANGES: { key: TrendRange; label: string; period: string }[] = [
  { key: "7d", label: "7 Days", period: "this week" },
  { key: "30d", label: "30 Days", period: "this month" },
  { key: "all", label: "All Time", period: "since you started" },
];

const SKILL: Record<Module, { label: string; color: string; tile: string; icon: string }> = {
  listening: { label: "Listening", color: "#2F6BFF", tile: "#E0ECFF", icon: PROGRESS_ICONS.listening },
  reading: { label: "Reading", color: "#12B886", tile: "#DDF7EE", icon: PROGRESS_ICONS.reading },
  speaking: { label: "Speaking", color: "#7C5CFF", tile: "#EEE9FF", icon: PROGRESS_ICONS.speaking },
  writing: { label: "Writing", color: "#FF8A00", tile: "#FFF1DC", icon: PROGRESS_ICONS.writing },
};
/** Figma order: outer to inner ring, and legend order. */
const RING_ORDER: Module[] = ["listening", "reading", "speaking", "writing"];

/** Figma Progress & Analytics (1:2580). */
export default function ProgressTab() {
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((s) => s.profile);
  const localTarget = useOnboardingStore((s) => s.targetBand);
  const diagnostic = useDiagnosticStore((s) => s.scores);
  const { attempts: dbAttempts, weaknesses, loading, reload } = useDashboard();
  const [range, setRange] = useState<TrendRange>("7d");

  const target = profile?.target_band != null ? Number(profile.target_band) : localTarget;

  // Before any synced attempt, the Quick Band Check on this phone is the starting point.
  const attempts: Attempt[] = useMemo(() => {
    if (dbAttempts.length || !diagnostic) return dbAttempts;
    const now = new Date().toISOString();
    return MODULES.filter((m) => diagnostic[m] > 0).map((m) => ({ module: m, overall_band: diagnostic[m], created_at: now, mode: "diagnostic" }));
  }, [dbAttempts, diagnostic]);

  const trend = useMemo(() => bandTrend(attempts, range), [attempts, range]);
  const known = trend.filter((p) => p.band != null) as (TrendPoint & { band: number })[];
  const first = known[0]?.band ?? null;
  const last = known[known.length - 1]?.band ?? null;
  const delta = first != null && last != null ? last - first : null;
  const period = RANGES.find((r) => r.key === range)!.period;
  const subtitle =
    last == null
      ? "Your trend starts with your first test"
      : delta! > 0
        ? `Up from ${first!.toFixed(1)} to ${last.toFixed(1)} ${period}`
        : delta! < 0
          ? `Down from ${first!.toFixed(1)} to ${last.toFixed(1)} ${period}`
          : `Holding at ${last.toFixed(1)} ${period}`;
  const bands = latestBands(attempts);

  return (
    <LinearGradient colors={["#EBF0FA", "#F2F5FA", "#F2F5FA"]} locations={[0, 0.3, 1]} style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Progress
          </Text>
          {delta != null && delta !== 0 ? (
            <View style={[styles.delta, delta < 0 && { backgroundColor: "#FDE8E8" }]}>
              <View style={delta < 0 ? { transform: [{ rotate: "180deg" }] } : undefined}>
                <SvgXml xml={tint(PROGRESS_ICONS.up, delta > 0 ? "#0E804B" : "#C2410C")} width={14} height={14} />
              </View>
              <Text style={[styles.deltaText, delta < 0 && { color: "#C2410C" }]}>
                {delta > 0 ? "+" : "−"}
                {Math.abs(delta).toFixed(1)} band
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.segments}>
          {RANGES.map((r) => {
            const on = r.key === range;
            return (
              <Pressable key={r.key} onPress={() => setRange(r.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.segment, on && styles.segmentOn]}>
                <Text style={[styles.segmentText, { color: on ? colors.ink : colors.textSubtle }]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 16 }}>
          {/* Kilo's weekly report */}
          <Tap onPress={() => router.push("/weekly-report")} style={styles.weekly} accessibilityRole="button" accessibilityLabel="Open your weekly report from Kilo">
            <View style={styles.weeklyKilo}>
              <Critter who="kilo" size={58} mood="happy" gesture="wave" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.weeklyTitle}>Your weekly report</Text>
              <Text style={styles.weeklySub}>What improved, what slipped and next week&apos;s focus</Text>
            </View>
            <SvgXml xml={WEEKLY_CHEVRON} width={18} height={18} />
          </Tap>

          {/* Band score trend */}
          <Card>
            <View style={{ gap: 14 }}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.cardTitle}>Band score trend</Text>
                  <Text style={styles.caption}>{subtitle}</Text>
                </View>
                {last != null ? (
                  <View style={styles.current}>
                    <Text style={styles.currentText}>{last.toFixed(1)}</Text>
                  </View>
                ) : null}
              </View>
              <TrendChart points={trend} target={target} />
            </View>
          </Card>

          {/* Band by skill */}
          <Card>
            <View style={styles.skillRow}>
              <Donut bands={bands} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.caption}>BAND BY SKILL</Text>
                {RING_ORDER.map((m) => (
                  <View key={m} style={styles.legendRow}>
                    <View style={styles.legendLeft}>
                      <View style={[styles.dot, { backgroundColor: SKILL[m].color }]} />
                      <Text style={styles.legendLabel}>{SKILL[m].label}</Text>
                    </View>
                    <Text style={styles.legendValue}>{bands[m] != null ? bands[m]!.toFixed(1) : "–"}</Text>
                  </View>
                ))}
              </View>
            </View>
          </Card>

          {/* Top weaknesses */}
          <Card>
            <View style={{ gap: 12 }}>
              <Text style={styles.cardTitle}>Top weaknesses to fix</Text>
              {weaknesses.length ? (
                <View style={{ gap: 8 }}>
                  {weaknesses.slice(0, 3).map((w) => (
                    <View key={w.skill_tag} style={styles.weakItem}>
                      <View style={[styles.weakTile, { backgroundColor: SKILL[w.module].tile }]}>
                        <SvgXml xml={SKILL[w.module].icon} width={18} height={18} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.weakTitle} numberOfLines={1}>
                          {humanizeTag(w.skill_tag)}
                        </Text>
                        <Text style={styles.caption}>{Math.round(w.accuracy_percent)}% accuracy</Text>
                      </View>
                      <Pressable onPress={() => openDrill({ source: "progress", tag: w.skill_tag, module: w.module })} accessibilityRole="button" accessibilityLabel={`Fix-it drill: ${humanizeTag(w.skill_tag)}`} style={styles.drillLip}>
                        <View style={styles.drill}>
                          <Text style={styles.drillText}>Drill</Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : (
                <KiloSays size={72} mood="think" text="Finish a test or two and I'll rank your weak spots here, with a drill for each." />
              )}
            </View>
          </Card>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

/** White card with the Figma 3px #D6E1F5 lip. */
function Card({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.cardLip}>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

const CHART_H = 150;

/** Keeps NaN / Infinity out of SVG coordinates (empty or flat data). */
function safeFinite(n: number, fallback: number): number {
  return Number.isFinite(n) ? n : fallback;
}
const Y_LOW = 103.2; // lowest grid line
const Y_TARGET = 35; // dashed target line

function TrendChart({ points, target }: { points: TrendPoint[]; target: number }) {
  const [w, setW] = useState(318);
  const vals = points.map((p) => p.band).filter((b): b is number => b != null);
  const hi = Math.max(target, ...vals);
  const lo = Math.min(Math.floor(Math.min(target - 1.5, ...vals) * 2) / 2, hi - 0.5);
  const span = hi - lo > 0 ? hi - lo : 1;
  const y = (b: number) => safeFinite(Y_LOW - ((b - lo) * (Y_LOW - Y_TARGET)) / span, Y_LOW);
  const x = (i: number) => safeFinite(8 + (i * (w - 16)) / Math.max(1, points.length - 1), 8);
  const todayIdx = points.findIndex((p) => p.isToday);
  const grid = [lo, lo + 0.5, lo + 1].filter((g) => g < hi - 0.01);

  const pts = points.map((p, i) => (p.band != null ? { x: x(i), y: y(p.band), p } : null)).filter((v): v is { x: number; y: number; p: TrendPoint } => v != null);
  let line = "";
  pts.forEach((pt, i) => {
    if (i === 0) line = `M${pt.x} ${pt.y}`;
    else {
      const prev = pts[i - 1];
      const mx = (prev.x + pt.x) / 2;
      line += ` C${mx} ${prev.y} ${mx} ${pt.y} ${pt.x} ${pt.y}`;
    }
  });
  const area = pts.length > 1 ? `${line} V126 H${pts[0].x} Z` : "";
  const lastIdx = pts.length - 1;

  return (
    <View style={{ height: CHART_H }} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={`Band trend: ${points.map((p) => `${p.label} ${p.band != null ? p.band.toFixed(1) : "no score"}`).join(", ")}`}>
      <Svg width={w} height={CHART_H}>
        <Defs>
          <SvgGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#2F6BFF" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#2F6BFF" stopOpacity={0} />
          </SvgGradient>
        </Defs>
        {grid.map((g) => (
          <Line key={g} x1={0} x2={w} y1={y(g)} y2={y(g)} stroke={colors.chip} strokeWidth={1} />
        ))}
        <Line x1={0} x2={w} y1={Y_TARGET} y2={Y_TARGET} stroke="#FFCF3F" strokeWidth={1.5} strokeDasharray="4,4" />
        {area ? <Path d={area} fill="url(#area)" /> : null}
        {line ? <Path d={line} stroke={colors.primary} strokeWidth={3} strokeLinecap="round" fill="none" /> : null}
        {pts.map((pt, i) =>
          i === lastIdx ? (
            <G key={i}>
              <Circle cx={pt.x} cy={pt.y} r={11} fill={colors.primary} fillOpacity={0.15} />
              <Circle cx={pt.x} cy={pt.y} r={5.5} fill={colors.primary} stroke="#FFFFFF" strokeWidth={2.5} />
            </G>
          ) : pt.p.hasAttempt || i === 0 ? (
            <Circle key={i} cx={pt.x} cy={pt.y} r={3.5} fill="#FFFFFF" stroke={colors.primary} strokeWidth={2} />
          ) : null,
        )}
      </Svg>
      <View style={[styles.targetTag, { top: Y_TARGET - 9 }]}>
        <Text style={styles.targetText}>Target {target.toFixed(1)}</Text>
      </View>
      {points.map((p, i) => (
        <Text key={i} style={[styles.axis, { left: x(i) - 20, color: i === (todayIdx >= 0 ? todayIdx : points.length - 1) ? colors.ink : colors.placeholder }]}>
          {p.label}
        </Text>
      ))}
    </View>
  );
}

/** Four concentric rings (radius 54/42/30/18, stroke 8): Listening outside to Writing inside. */
function Donut({ bands }: { bands: Record<Module, number | null> }) {
  return (
    <Svg width={128} height={128}>
      {RING_ORDER.map((m, i) => {
        const r = 54 - i * 12;
        const c = 2 * Math.PI * r;
        const frac = bands[m] != null ? Math.max(0, Math.min(1, bands[m]! / 9)) : 0;
        return [
          <Circle key={`${m}-t`} cx={64} cy={64} r={r} stroke={colors.chip} strokeWidth={8} fill="none" />,
          frac > 0 ? (
            <Circle
              key={`${m}-a`}
              cx={64}
              cy={64}
              r={r}
              stroke={SKILL[m].color}
              strokeWidth={8}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${c * frac} ${c}`}
              transform="rotate(-90 64 64)"
            />
          ) : null,
        ];
      })}
    </Svg>
  );
}

const WEEKLY_CHEVRON = `<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" stroke="${colors.white}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const styles = StyleSheet.create({
  weekly: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, backgroundColor: colors.primary, paddingVertical: 12, paddingRight: 16, paddingLeft: 12 },
  weeklyKilo: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" },
  weeklyTitle: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.white },
  weeklySub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.primaryTint },
  root: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 120, gap: 14 },
  header: { height: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28, color: colors.ink },
  delta: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#DDF7EE", borderRadius: 14, paddingVertical: 6, paddingLeft: 10, paddingRight: 12 },
  deltaText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: "#0E804B" },

  segments: { height: 44, flexDirection: "row", gap: 4, padding: 4, borderRadius: 16, backgroundColor: "#EEF2F7" },
  segment: { flex: 1, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segmentOn: {
    backgroundColor: colors.surface,
    shadowColor: "#0F172A",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18 },

  cardLip: { borderRadius: 20, backgroundColor: colors.track, paddingBottom: 3 },
  card: { borderRadius: 20, borderWidth: 1, borderColor: colors.track, backgroundColor: colors.surface, padding: 16 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.ink },
  caption: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 13, letterSpacing: -0.24, color: colors.textSubtle },
  current: { backgroundColor: colors.ink, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 10 },
  currentText: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: "#FFFFFF" },

  targetTag: { position: "absolute", left: 0, backgroundColor: "#FFF5DB", borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8 },
  targetText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 12, letterSpacing: -0.24, color: "#9E6603" },
  axis: { position: "absolute", top: 134, width: 40, textAlign: "center", fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 12, letterSpacing: -0.24 },

  skillRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  legendRow: { height: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  legendLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  legendLabel: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.chipInk },
  legendValue: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.ink },

  weakItem: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#F8FAFC", borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 },
  weakTile: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  weakTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  drillLip: { borderRadius: 16, backgroundColor: colors.primaryShadow, paddingBottom: 3 },
  drill: { borderRadius: 16, backgroundColor: colors.primary, paddingVertical: 7, paddingHorizontal: 14 },
  drillText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: "#FFFFFF" },
});
