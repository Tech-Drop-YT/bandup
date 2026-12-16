import { useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import DateTimePicker from "@react-native-community/datetimepicker";
import Animated, { FadeIn, FadeOut, FadeOutUp } from "react-native-reanimated";
import { Tap } from "@/components/Tap";
import { Critter } from "@/components/cast/Critter";
import type { Mood } from "@/components/cast/cast";
import { oneYearFromToday, pickExamDate, saveExamDate } from "@/lib/examDate";
import { useCountdownHydrated, useCountdownStore } from "@/store/useCountdownStore";
import { todayKey } from "@/store/useRoadmapStore";
import { fromIsoDate, isoDaysFromToday, toIsoDate } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

type Props = {
  examDate: string | null;
  target: number;
  /** Band from the Quick Band Check (the starting point), if taken. */
  startBand: number | null;
  /** Latest estimated overall band. */
  nowBand: number | null;
};

const DAY = 24 * 60 * 60 * 1000;

/** Signed whole days until the exam (negative once it has passed). */
function daysLeftSigned(iso: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((fromIsoDate(iso).getTime() - today.getTime()) / DAY);
}

function urgency(days: number): { line: string; mood: Mood; tone: string } {
  if (days <= 0) return { line: "Exam day. Breathe, read every question twice. You've got this.", mood: "cheer", tone: "#FACC15" };
  if (days === 1) return { line: "Tomorrow! Light review only, then an early night.", mood: "wow", tone: "#FACC15" };
  if (days <= 7) return { line: "Exam week. Full mocks and exam-style practice, then rest.", mood: "wow", tone: "#FDBA74" };
  if (days <= 14) return { line: "Final two weeks. Your plan now adds full timed mocks.", mood: "think", tone: "#FDBA74" };
  if (days <= 30) return { line: "Final month. Every session moves your band now.", mood: "happy", tone: "#BFDBFE" };
  if (days <= 60) return { line: "The clock is running. Make it a daily habit.", mood: "happy", tone: "#BFDBFE" };
  return { line: "Plenty of runway. Small steps every day win this.", mood: "calm", tone: "#BFDBFE" };
}

/**
 * Home's top card: days left until the exam (it ticks down each day you open the app),
 * what that means for today, and the band journey from your start to your target.
 */
export function ExamCountdownCard({ examDate, target, startBand, nowBand }: Props) {
  const [iosPicker, setIosPicker] = useState(false);
  const hydrated = useCountdownHydrated();
  // A new calendar day while the app was in the background: remount so the number ticks down.
  const [day, setDay] = useState(todayKey());
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setDay(todayKey());
    });
    return () => sub.remove();
  }, []);
  const openPicker = () => {
    if (!pickExamDate(examDate)) setIosPicker((v) => !v);
  };

  return (
    <View style={styles.lip}>
      <LinearGradient colors={[colors.primary, colors.primaryDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        {examDate ? hydrated ? <Countdown key={`${examDate}:${day}`} examDate={examDate} onEdit={openPicker} /> : <View style={{ height: 120 }} /> : <NoDate onSet={openPicker} />}
        <BandJourney target={target} startBand={startBand} nowBand={nowBand} />
      </LinearGradient>
      {iosPicker && Platform.OS === "ios" ? (
        <View style={styles.iosPicker}>
          <DateTimePicker
            value={fromIsoDate(examDate ?? isoDaysFromToday(60))}
            mode="date"
            display="inline"
            minimumDate={new Date()}
            maximumDate={oneYearFromToday()}
            accentColor={colors.primary}
            onValueChange={(_e, d) => {
              setIosPicker(false);
              void saveExamDate(toIsoDate(d));
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function Countdown({ examDate, onEdit }: { examDate: string; onEdit: () => void }) {
  const days = daysLeftSigned(examDate);
  const shownDays = Math.max(0, days);
  const lastSeen = useCountdownStore((s) => s.lastSeen[examDate]);
  const setSeen = useCountdownStore((s) => s.setSeen);
  // A new day since last time: count down from yesterday's number, show "-1 day".
  const [display, setDisplay] = useState(lastSeen != null && lastSeen > shownDays && lastSeen - shownDays <= 30 ? lastSeen : shownDays);
  const [ticked, setTicked] = useState(0);

  // Once per mount: tick from the last number seen down to today's.
  useEffect(() => {
    const from = display;
    if (from > shownDays) {
      setTicked(from - shownDays);
      let v = from;
      const t = setInterval(() => {
        v -= 1;
        setDisplay(v);
        if (v <= shownDays) clearInterval(t);
      }, Math.max(120, 700 / (from - shownDays)));
      const hide = setTimeout(() => setTicked(0), 3200);
      setSeen(examDate, shownDays);
      return () => {
        clearInterval(t);
        clearTimeout(hide);
      };
    }
    setSeen(examDate, shownDays);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examDate]);

  if (days < 0) {
    return (
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.kicker}>EXAM COUNTDOWN</Text>
          <Text style={styles.headline}>Your exam date has passed</Text>
          <Text style={styles.line}>Booked a new one, or retaking? Set the date and we'll re-plan your days.</Text>
          <EditButton label="Set my next exam date" onPress={onEdit} />
        </View>
        <KiloSpot>
          <Critter who="kilo" size={100} style={{ marginBottom: -26 }} mood="think" enter />
        </KiloSpot>
      </View>
    );
  }

  const u = urgency(days);
  const date = fromIsoDate(examDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return (
    <View style={styles.topRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.kicker}>EXAM COUNTDOWN</Text>
        <View style={styles.numberRow}>
          <Text style={styles.number} accessibilityLabel={`${shownDays} days until your exam on ${date}`}>
            {display}
          </Text>
          <View style={{ paddingBottom: 9 }}>
            <Text style={styles.unit}>{display === 1 ? "day left" : "days left"}</Text>
            <Tap onPress={onEdit} accessibilityRole="button" accessibilityLabel="Change exam date" hitSlop={8}>
              <Text style={styles.date}>{date} · Edit</Text>
            </Tap>
          </View>
          {ticked > 0 ? (
            <Animated.View entering={FadeIn.duration(200)} exiting={FadeOutUp.duration(500)} style={styles.tick}>
              <Text style={styles.tickText}>−{ticked} {ticked === 1 ? "day" : "days"}</Text>
            </Animated.View>
          ) : null}
        </View>
        <View style={[styles.urgency, { borderLeftColor: u.tone }]}>
          <Text style={styles.line}>{u.line}</Text>
        </View>
      </View>
      <View style={{ alignItems: "center" }}>
        {ticked > 0 ? (
          <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(300)} style={styles.say}>
            <Text style={styles.sayText}>1 day closer!</Text>
          </Animated.View>
        ) : null}
        <KiloSpot>
          <Critter who="kilo" size={100} style={{ marginBottom: -26 }} mood={ticked > 0 ? "wow" : u.mood} gesture={ticked > 0 ? "point" : days <= 0 ? "cheer" : "none"} enter />
        </KiloSpot>
      </View>
    </View>
  );
}

/** Kilo in a pale round badge, so his blue headband reads on the blue card. */
function KiloSpot({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.spot}>{children}</View>
  );
}

function NoDate({ onSet }: { onSet: () => void }) {
  return (
    <View style={styles.topRow}>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.kicker}>EXAM COUNTDOWN</Text>
        <Text style={styles.headline}>When is your exam?</Text>
        <Text style={styles.line}>Add the date and we'll count down the days and pace your plan to it.</Text>
        <EditButton label="Set exam date" onPress={onSet} />
      </View>
      <KiloSpot>
          <Critter who="kilo" size={100} style={{ marginBottom: -26 }} mood="think" enter />
        </KiloSpot>
    </View>
  );
}

function EditButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.edit, { opacity: pressed ? 0.85 : 1 }]}>
      <Text style={styles.editText}>{label}</Text>
    </Tap>
  );
}

/** Start -> now -> target on one bar (band 4 to 9). */
function BandJourney({ target, startBand, nowBand }: { target: number; startBand: number | null; nowBand: number | null }) {
  const lo = 4;
  const hi = 9;
  const at = (b: number) => `${Math.max(0, Math.min(1, (b - lo) / (hi - lo))) * 100}%` as const;
  const gain = startBand != null && nowBand != null ? nowBand - startBand : null;
  const togo = nowBand != null ? Math.max(0, target - nowBand) : null;
  const note =
    nowBand == null
      ? "Take the Quick Band Check to see where you start"
      : togo === 0
        ? "You're at your target. Keep it there."
        : `${togo!.toFixed(1)} to go${gain != null && gain > 0 ? ` · up ${gain.toFixed(1)} since your Band Check` : ""}`;
  return (
    <View style={styles.journey} accessible accessibilityLabel={`Band now ${nowBand?.toFixed(1) ?? "unknown"}, target ${target.toFixed(1)}. ${note}`}>
      <View style={styles.journeyHead}>
        <Text style={styles.journeyLabel}>
          Band now <Text style={styles.journeyValue}>{nowBand != null ? nowBand.toFixed(1) : "–"}</Text>
        </Text>
        <Text style={styles.journeyLabel}>
          Target <Text style={styles.journeyValue}>{target.toFixed(1)}</Text>
        </Text>
      </View>
      <View style={styles.track}>
        {nowBand != null ? <View style={[styles.fill, { width: at(nowBand) }]} /> : null}
        {startBand != null && nowBand != null && startBand !== nowBand ? <View style={[styles.startDot, { left: at(startBand) }]} /> : null}
        {nowBand != null ? <View style={[styles.nowDot, { left: at(nowBand) }]} /> : null}
        <View style={[styles.flag, { left: at(target) }]} />
      </View>
      <Text style={styles.journeyNote}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lip: { marginHorizontal: 20, marginTop: 6, borderRadius: 24, backgroundColor: colors.primaryShadow, paddingBottom: 4 },
  card: { borderRadius: 24, padding: 16, paddingBottom: 14, gap: 14, overflow: "hidden" },
  topRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  kicker: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 1, color: "rgba(255,255,255,0.75)" },
  numberRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  number: { fontFamily: fonts.brand, fontSize: 60, lineHeight: 68, color: "#FFFFFF" },
  unit: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 22, color: "#FFFFFF" },
  date: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: "rgba(255,255,255,0.8)", textDecorationLine: "underline" },
  tick: { position: "absolute", right: 0, top: 6, backgroundColor: colors.accentYellow, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
  tickText: { fontFamily: fonts.heading, fontSize: 12, color: colors.inkDeep },
  urgency: { borderLeftWidth: 3, paddingLeft: 8, marginTop: 2 },
  headline: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, color: "#FFFFFF" },
  line: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: "rgba(255,255,255,0.92)" },
  say: { backgroundColor: colors.surface, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 8, marginBottom: 2 },
  sayText: { fontFamily: fonts.heading, fontSize: 12, color: colors.ink },
  edit: { alignSelf: "flex-start", marginTop: 4, backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 16 },
  editText: { fontFamily: fonts.heading, fontSize: 14, color: colors.primary },
  journey: { backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 16, padding: 12, gap: 8 },
  journeyHead: { flexDirection: "row", justifyContent: "space-between" },
  journeyLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: "rgba(255,255,255,0.8)" },
  journeyValue: { fontFamily: fonts.brand, fontSize: 16, color: "#FFFFFF" },
  track: { height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.22)", justifyContent: "center" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: colors.accentYellow },
  startDot: { position: "absolute", width: 10, height: 10, marginLeft: -5, borderRadius: 5, borderWidth: 2, borderColor: "#FFFFFF", backgroundColor: colors.primaryDark },
  nowDot: { position: "absolute", width: 16, height: 16, marginLeft: -8, borderRadius: 8, borderWidth: 3, borderColor: "#FFFFFF", backgroundColor: colors.accentYellow },
  flag: { position: "absolute", width: 4, height: 18, marginLeft: -2, borderRadius: 2, backgroundColor: "#FFFFFF" },
  journeyNote: { fontFamily: fonts.bodyMedium, fontSize: 12, color: "rgba(255,255,255,0.85)" },
  spot: { width: 92, height: 92, borderRadius: 46, overflow: "hidden", alignItems: "center", justifyContent: "flex-end", backgroundColor: "#DCE7FF", borderWidth: 3, borderColor: "rgba(255,255,255,0.6)" },
  iosPicker: { marginTop: 8, backgroundColor: colors.surface, borderRadius: 20, padding: 8 },
});
