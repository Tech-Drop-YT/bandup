import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeOutUp, SlideInUp } from "react-native-reanimated";
import { Tap } from "@/components/Tap";
import { Critter } from "@/components/cast/Critter";
import { useCountdownHydrated, useCountdownStore } from "@/store/useCountdownStore";
import { colors, fonts } from "@/theme/tokens";

const MILESTONES = [3, 7, 14, 21, 30, 50, 100];

/** Kilo pops in to celebrate when the streak goes up since the last visit. */
export function StreakToast({ streak, top, userId }: { streak: number; top: number; userId: string }) {
  const hydrated = useCountdownHydrated();
  const last = useCountdownStore((s) => s.lastStreak[userId] ?? 0);
  const setLast = useCountdownStore((s) => s.setLastStreak);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (streak > last && streak > 0) {
      setShow(true);
      setLast(userId, streak);
    } else if (streak < last) setLast(userId, streak);
  }, [hydrated, streak, last, setLast, userId]);

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), 4200);
    return () => clearTimeout(t);
  }, [show]);

  if (!show) return null;
  const milestone = MILESTONES.includes(streak);
  return (
    <Animated.View entering={SlideInUp.springify().damping(14)} exiting={FadeOutUp.duration(250)} style={[styles.wrap, { top }]}>
      <Tap onPress={() => setShow(false)} accessibilityRole="button" accessibilityLabel={`${streak} day streak. Dismiss`} style={styles.card}>
        <View style={styles.kilo}>
          <Critter who="kilo" size={64} mood="cheer" gesture="cheer" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{streak === 1 ? "Streak started!" : `${streak}-day streak!`}</Text>
          <Text style={styles.body}>{milestone ? "A milestone. Habits like this are what move bands." : streak === 1 ? "Come back tomorrow to keep it going." : "You showed up again. That's how bands go up."}</Text>
        </View>
        <Text style={styles.flame}>{streak}</Text>
      </Tap>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, zIndex: 20 },
  card: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.inkDeep, borderRadius: 22, paddingVertical: 8, paddingRight: 16, paddingLeft: 8, shadowColor: colors.ink, shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  kilo: { width: 64, height: 60, borderRadius: 18, overflow: "hidden", backgroundColor: "#DCE7FF", alignItems: "center", justifyContent: "flex-end" },
  title: { fontFamily: fonts.heading, fontSize: 17, color: "#FFFFFF" },
  body: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: "rgba(255,255,255,0.8)" },
  flame: { fontFamily: fonts.brand, fontSize: 28, color: colors.accentYellow },
});
