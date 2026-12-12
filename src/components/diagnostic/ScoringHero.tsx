import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { SvgXml } from "react-native-svg";
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { KILO_SCORING_SVG, SPARKLE_STAR_PATH } from "@/components/diagnostic/scoringArt";
import { SPARKLE_COLOR } from "@/components/splash/splashArt";
import { colors, fonts } from "@/theme/tokens";

const RING = 166; // 156 ring + 10 stroke
const R = 78;
const C = 2 * Math.PI * R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** Navy arc and score pill (the person asked for #0F172A). */
const NAVY = "#0F172A";
/** Unfilled ring track, light gray so the band share reads against the full circle. */
const TRACK = "#E2E8F0";

/**
 * Figma "Frame 57" (167x177) in Scoring · In Progress (1:1731):
 * white ring, white inner disc, Kilo, three sparkles, a navy arc that animates to `progress`
 * (0-1, 600ms ease) and the navy band pill on the ring's bottom edge once `band` is set.
 */
export function ScoringHero({ band, progress = 0 }: { band?: number | null; progress?: number }) {
  const p = useSharedValue(0);
  const chip = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(Math.max(0, Math.min(1, progress)), { duration: 600 });
  }, [p, progress]);
  const hasBand = band != null;
  useEffect(() => {
    chip.value = withTiming(hasBand ? 1 : 0, { duration: 300 });
  }, [chip, hasBand]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: C * (1 - p.value),
    strokeOpacity: p.value > 0.002 ? 1 : 0,
  }));
  const chipStyle = useAnimatedStyle(() => ({
    opacity: chip.value,
    transform: [{ scale: 0.85 + 0.15 * chip.value }],
  }));

  return (
    <View style={styles.hero}>
      <Svg width={RING} height={RING} style={styles.ring}>
        <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={TRACK} strokeWidth={10} fill="none" />
        <AnimatedCircle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          stroke={NAVY}
          strokeWidth={10}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          animatedProps={arcProps}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <View style={styles.inner} />
      <View style={styles.kilo}>
        <SvgXml xml={KILO_SCORING_SVG} width={112} height={90} />
      </View>
      <Star left={-13} top={13} size={20} color={SPARKLE_COLOR} />
      <Star left={181} top={47} size={14} color={colors.primary} />
      <Star left={167} top={15} size={10} color={SPARKLE_COLOR} />
      <View style={styles.chipRow} pointerEvents="none">
        <Animated.View style={[styles.chip, chipStyle]} accessibilityLabel={hasBand ? `Band ${band.toFixed(1)}` : undefined}>
          <Text style={styles.chipText}>{hasBand ? band.toFixed(1) : ""}</Text>
        </Animated.View>
      </View>
    </View>
  );
}

function Star({ left, top, size, color }: { left: number; top: number; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute", left, top }}>
      <Path d={SPARKLE_STAR_PATH} fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  hero: { width: 167, height: 177, alignSelf: "center" },
  ring: { position: "absolute", left: 0, top: 2 },
  inner: { position: "absolute", left: 17, top: 19, width: 132, height: 132, borderRadius: 66, backgroundColor: colors.surface },
  kilo: { position: "absolute", left: 27, top: 41 },
  chipRow: { position: "absolute", left: 0, right: 0, top: 153, alignItems: "center" },
  chip: {
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 38,
    backgroundColor: NAVY,
    borderWidth: 1,
    borderColor: colors.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 22, color: "#FFFFFF", includeFontPadding: false },
});

/** Shared heading block: "Target: Band x" pill, 28px title, 16px subtitle (Figma "Heading"). */
export function ScoringHeading({ target, title, subtitle }: { target: number; title: string; subtitle: string }) {
  return (
    <View style={headingStyles.wrap}>
      <View style={headingStyles.pill}>
        <Text style={headingStyles.pillText}>Target: Band {target.toFixed(1)}</Text>
      </View>
      <View style={{ gap: 12, alignSelf: "stretch" }}>
        <Text style={headingStyles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={headingStyles.subtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

const headingStyles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 14, paddingHorizontal: 20 },
  pill: { backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 14 },
  pillText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.ink },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28, color: colors.ink, textAlign: "center" },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.textBody, textAlign: "center" },
});
