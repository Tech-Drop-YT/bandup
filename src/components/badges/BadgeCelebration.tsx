import { useEffect } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { Critter } from "@/components/cast/Critter";
import { Medal } from "@/components/badges/Medal";
import type { Badge } from "@/lib/badges";
import { badgeTones, colors, fonts } from "@/theme/tokens";

const SPARKS = [
  { x: -96, y: -40, d: 0 },
  { x: 92, y: -56, d: 120 },
  { x: -70, y: 52, d: 240 },
  { x: 84, y: 40, d: 360 },
  { x: 0, y: -92, d: 180 },
];

/** Kilo cheering a newly earned badge. Shows the first one and counts the rest. */
export function BadgeCelebration({ badges, onClose }: { badges: Badge[]; onClose: () => void }) {
  const badge = badges[0];
  const pop = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    if (!badge) return;
    pop.value = 0;
    pop.value = withDelay(250, withSpring(1, { damping: 9, stiffness: 140 }));
    spin.value = withDelay(250, withSequence(withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }), withRepeat(withTiming(1.06, { duration: 900 }), -1, true)));
  }, [badge, pop, spin]);

  const medalStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value * (spin.value > 1 ? spin.value : 1) }, { rotate: `${(1 - Math.min(spin.value, 1)) * -25}deg` }],
    opacity: Math.min(1, pop.value * 2),
  }));

  if (!badge) return null;
  const more = badges.length - 1;
  const [face] = badgeTones[badge.tone];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.center} pointerEvents="box-none">
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.kicker}>NEW BADGE</Text>
          <View style={styles.stage}>
            {SPARKS.map((p, i) => (
              <Spark key={i} x={p.x} y={p.y} delay={p.d} color={i % 2 ? colors.accentYellow : face} />
            ))}
            <Animated.View style={medalStyle}>
              <Medal tone={badge.tone} glyph={badge.glyph} size={112} />
            </Animated.View>
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {badge.title}
          </Text>
          <View style={styles.kiloRow}>
            <Critter who="kilo" size={64} mood="cheer" gesture="cheer" talking enter />
            <View style={styles.bubble}>
              <Text style={styles.cheer}>{badge.cheer}</Text>
            </View>
          </View>
          {more > 0 ? <Text style={styles.more}>{`+${more} more ${more === 1 ? "badge" : "badges"} in your Profile`}</Text> : null}
          <View style={{ alignSelf: "stretch", gap: 4 }}>
            <Button label="Nice!" onPress={onClose} />
            <Pressable
              onPress={() => {
                onClose();
                router.navigate("/profile");
              }}
              accessibilityRole="button"
              style={styles.link}
            >
              <Text style={styles.linkText}>See all badges</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Spark({ x, y, delay, color }: { x: number; y: number; delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(300 + delay, withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })), -1, false));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateX: x }, { translateY: y }, { scale: 0.5 + t.value * 0.6 }, { rotate: "45deg" }],
  }));
  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(5,12,38,0.55)",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    alignSelf: "stretch",
    backgroundColor: colors.surface,
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    alignItems: "center",
    gap: 10,
  },
  kicker: {
    fontFamily: fonts.heading,
    fontSize: 12,
    letterSpacing: 1.2,
    color: colors.textSubtle,
  },
  stage: {
    width: 220,
    height: 150,
    alignItems: "center",
    justifyContent: "center",
  },
  spark: { position: "absolute", width: 10, height: 10, borderRadius: 2 },
  title: {
    fontFamily: fonts.brand,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
  },
  kiloRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    alignSelf: "stretch",
  },
  bubble: {
    flex: 1,
    backgroundColor: colors.chip,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cheer: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textBody,
  },
  more: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.textSecondary,
  },
  link: { alignSelf: "center", paddingVertical: 10 },
  linkText: { fontFamily: fonts.heading, fontSize: 14, color: colors.primary },
});
