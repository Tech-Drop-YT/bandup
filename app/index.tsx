import { useEffect, useState } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import Svg, { Defs, Path, RadialGradient, Rect, Stop, SvgXml } from "react-native-svg";
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { KILO_SPLASH_SVG, SPARKLE_COLOR, SPARKLE_PATH } from "@/components/splash/splashArt";
import { useAuthStore } from "@/store/useAuthStore";

/** Time on the splash before moving on, in ms. */
const SPLASH_DURATION = 2600;
/** When Kilo and the comet land, in ms. */
const LAUNCH_MS = 700;

/** The Figma frame is 390 x 844; art positions below are Figma coordinates. */
const DESIGN_W = 390;
const DESIGN_H = 844;

/**
 * Figma frame 1:155 split into layers so the comet can fly in:
 * the sky (gradient + streaks), the white comet trail with its halo, and the wordmark.
 */
const SKY = require("../assets/splash/splash-sky.jpg");
const TRAIL = require("../assets/splash/splash-trail.png");
const WORDMARK = require("../assets/splash/splash-wordmark.png");
const TRAIL_BOX = { x: 0, y: 280.33, w: 365.67, h: 437 };
const WORDMARK_BOX = { x: 127.67, y: 85, w: 135.67, h: 44.33 };

/** Render bounds of Kilo head (1:178) in the frame. */
const KILO_BOX = { x: 99.9, y: 319.9, w: 246.57, h: 210.91 };

const SPARKLES = [
  { x: 55.07, y: 319.9, size: 24.91, color: SPARKLE_COLOR },
  { x: 328, y: 248, size: 22, color: SPARKLE_COLOR },
  { x: 313.03, y: 528, size: 22, color: SPARKLE_COLOR },
] as const;

export default function SplashRoute() {
  const { width, height } = useWindowDimensions();
  /** Figma px to device px. The art is pinned to the top, like the Figma frame. */
  const s = width / DESIGN_W;

  const launch = useSharedValue(0);
  const burst = useSharedValue(0);
  const float = useSharedValue(0);
  const wordmark = useSharedValue(0);
  const sparkles = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  // The comet is a large PNG that decodes slower than the Kilo SVG. Launch only once it has
  // loaded, so Kilo and the trail always fly in as one piece (fallback after 1.2s).
  const [trailReady, setTrailReady] = useState(false);
  useEffect(() => {
    const fallback = setTimeout(() => setTrailReady(true), 1200);
    return () => clearTimeout(fallback);
  }, []);

  useEffect(() => {
    if (!trailReady) return;
    // Comet + Kilo fire in from off-screen bottom-left as one unit.
    launch.value = withTiming(1, { duration: LAUNCH_MS, easing: Easing.out(Easing.exp) });
    // Speed burst on arrival: a quick glow and scale pulse.
    burst.value = withDelay(LAUNCH_MS - 120, withSequence(withTiming(1, { duration: 160 }), withTiming(0, { duration: 420 })));
    // Sparkles pop 0 -> 1.2 -> 1 as Kilo lands.
    sparkles.forEach((v, i) => {
      v.value = withDelay(
        LAUNCH_MS - 80 + i * 90,
        withSequence(withTiming(1.2, { duration: 180, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 8, stiffness: 220 })),
      );
    });
    wordmark.value = withDelay(LAUNCH_MS + 250, withTiming(1, { duration: 450 }));
    float.value = withDelay(LAUNCH_MS + 300, withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true));

    let unsubscribe: (() => void) | undefined;
    const timer = setTimeout(() => {
      // Signed-in users (saved session) skip the welcome carousel.
      const go = (signedIn: boolean) => router.replace(signedIn ? "/home" : "/welcome");
      const auth = useAuthStore.getState();
      if (auth.initialized) return go(auth.session != null);
      unsubscribe = useAuthStore.subscribe((st) => {
        if (!st.initialized) return;
        unsubscribe?.();
        go(st.session != null);
      });
    }, SPLASH_DURATION);

    return () => {
      clearTimeout(timer);
      unsubscribe?.();
      cancelAnimation(float);
    };
    // Shared values are stable for the life of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trailReady]);

  const unitStyle = useAnimatedStyle(() => {
    const p = launch.value;
    // translate and scale share one progress value, so the trail's cut-off left edge stays off-screen.
    const scale = interpolate(p, [0, 1], [0.75, 1]) * (1 + 0.04 * burst.value);
    return {
      opacity: interpolate(p, [0, 0.15], [0, 1], "clamp"),
      transform: [{ translateX: interpolate(p, [0, 1], [-width, 0]) }, { translateY: interpolate(p, [0, 1], [height * 0.55, 0]) }, { scale }],
    };
  });
  const kiloFloat = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * s * float.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.55 * burst.value, transform: [{ scale: 0.8 + 0.4 * burst.value }] }));
  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmark.value,
    transform: [{ translateY: (1 - wordmark.value) * 8 * s }],
  }));

  const glowSize = KILO_BOX.w * 1.4 * s;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Image source={SKY} style={{ position: "absolute", left: 0, top: 0, width, height: DESIGN_H * s }} resizeMode="stretch" />

      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width, height: DESIGN_H * s }, unitStyle]}>
        <Image
          source={TRAIL}
          onLoad={() => setTrailReady(true)}
          fadeDuration={0}
          style={{ position: "absolute", left: TRAIL_BOX.x * s, top: TRAIL_BOX.y * s, width: TRAIL_BOX.w * s, height: TRAIL_BOX.h * s }}
          resizeMode="stretch"
        />
        <Animated.View
          style={[
            {
              position: "absolute",
              left: (KILO_BOX.x + KILO_BOX.w / 2) * s - glowSize / 2,
              top: (KILO_BOX.y + KILO_BOX.h / 2) * s - glowSize / 2,
              width: glowSize,
              height: glowSize,
            },
            glowStyle,
          ]}
        >
          <Svg width={glowSize} height={glowSize}>
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={glowSize} height={glowSize} fill="url(#glow)" />
          </Svg>
        </Animated.View>
        <Animated.View style={[{ position: "absolute", left: KILO_BOX.x * s, top: KILO_BOX.y * s }, kiloFloat]}>
          <SvgXml xml={KILO_SPLASH_SVG} width={KILO_BOX.w * s} height={KILO_BOX.h * s} />
        </Animated.View>
      </Animated.View>

      {SPARKLES.map((p, i) => (
        <Sparkle key={i} value={sparkles[i]} left={p.x * s} top={p.y * s} size={p.size * s} color={p.color} />
      ))}

      <Animated.Image
        source={WORDMARK}
        accessibilityLabel="bandup"
        style={[
          { position: "absolute", left: WORDMARK_BOX.x * s, top: WORDMARK_BOX.y * s, width: WORDMARK_BOX.w * s, height: WORDMARK_BOX.h * s },
          wordmarkStyle,
        ]}
        resizeMode="stretch"
      />
    </View>
  );
}

function Sparkle({ value, left, top, size, color }: { value: SharedValue<number>; left: number; top: number; size: number; color: string }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, value.value * 1.5), transform: [{ scale: value.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left, top, width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 22 22">
        <Path d={SPARKLE_PATH} fill={color} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Matches the bottom of the Figma gradient, for screens taller than 390:844.
  root: { flex: 1, backgroundColor: "#0E1F78", overflow: "hidden" },
});
