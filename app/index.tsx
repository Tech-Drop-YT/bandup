import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KiloHead } from "@/components/mascot/KiloHead";
import { Sparkle } from "@/components/Sparkle";
import { Wordmark } from "@/components/Wordmark";
import { useAuthStore } from "@/store/useAuthStore";
import { colors } from "@/theme/tokens";

/** Time on the splash before moving on, in ms. */
const SPLASH_DURATION = 2200;

/** The Figma frame is 390 x 844; art positions below are in that space. */
const DESIGN_W = 390;
const DESIGN_H = 844;

/** Comet trail geometry: a rounded band rising at 35 degrees to a head behind Kilo. */
const TRAIL_ANGLE = "-35deg";
const HEAD = { x: 240, y: 430 };

function trailBand(length: number, thickness: number) {
  const reach = length / 2 - thickness / 2;
  const cx = HEAD.x - reach * Math.cos((35 * Math.PI) / 180);
  const cy = HEAD.y + reach * Math.sin((35 * Math.PI) / 180);
  return { left: cx - length / 2, top: cy - thickness / 2, width: length, height: thickness };
}

const SPARKLES = [
  { x: 55, y: 320, size: 26, color: colors.accentYellow, delay: 0 },
  { x: 328, y: 248, size: 22, color: colors.accentYellow, delay: 350 },
  { x: 312, y: 528, size: 22, color: colors.accentSky, delay: 700 },
] as const;

export default function SplashRoute() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const scale = Math.min(width / DESIGN_W, height / DESIGN_H);
  const canvasLeft = (width - DESIGN_W * scale) / 2;
  const canvasTop = (height - DESIGN_H * scale) / 2;

  const entrance = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const twinkles = useRef(SPARKLES.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    Animated.timing(entrance, {
      toValue: 1,
      duration: 750,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: true,
    }).start();

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    floatLoop.start();

    const twinkleLoops = twinkles.map((value, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(SPARKLES[i].delay),
          Animated.timing(value, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(value, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      ),
    );
    twinkleLoops.forEach((loop) => loop.start());

    let unsubscribe: (() => void) | undefined;
    const timer = setTimeout(() => {
      // Signed-in users (saved session) skip the welcome carousel.
      const go = (signedIn: boolean) => router.replace(signedIn ? "/home" : "/welcome");
      const auth = useAuthStore.getState();
      if (auth.initialized) return go(auth.session != null);
      unsubscribe = useAuthStore.subscribe((s) => {
        if (!s.initialized) return;
        unsubscribe?.();
        go(s.session != null);
      });
    }, SPLASH_DURATION);

    return () => {
      clearTimeout(timer);
      unsubscribe?.();
      floatLoop.stop();
      twinkleLoops.forEach((loop) => loop.stop());
    };
  }, [entrance, float, twinkles]);

  const artStyle = {
    opacity: entrance,
    transform: [{ scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
  };
  const wordmarkStyle = {
    opacity: entrance,
    transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
  };
  const kiloFloat = {
    transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }, { rotate: "12deg" }],
  };

  const halo = trailBand(780, 262);
  const trail = trailBand(760, 224);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <LinearGradient colors={colors.splashGradient} locations={[0, 0.5, 1]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />

      {/* Art canvas in Figma coordinates, scaled to the device. */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: canvasLeft,
            top: canvasTop,
            width: DESIGN_W,
            height: DESIGN_H,
            transform: [
              { translateX: (DESIGN_W * (scale - 1)) / 2 },
              { translateY: (DESIGN_H * (scale - 1)) / 2 },
              { scale },
            ],
          },
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, artStyle]}>
          {/* Faint speed streaks */}
          <View style={[styles.streak, { left: -30, top: 190, width: 150, height: 24, opacity: 0.08 }]} />
          <View style={[styles.streak, { left: 50, top: 200, width: 70, height: 12, opacity: 0.08 }]} />
          <View style={[styles.streak, { left: 315, top: 290, width: 72, height: 12, opacity: 0.1 }]} />
          <View style={[styles.streak, { left: 170, top: 640, width: 190, height: 44, opacity: 0.06 }]} />

          {/* Comet trail: soft halo, then the solid white band */}
          <View style={[styles.band, halo, { backgroundColor: "rgba(255,255,255,0.14)" }]} />
          <View style={[styles.band, trail, { backgroundColor: colors.white }]} />

          {/* Kilo at the head of the trail */}
          <Animated.View style={[{ position: "absolute", left: HEAD.x - 100, top: HEAD.y - 106 }, kiloFloat]}>
            <KiloHead width={212} />
          </Animated.View>

          {SPARKLES.map((s, i) => (
            <Animated.View
              key={i}
              style={{
                position: "absolute",
                left: s.x,
                top: s.y,
                opacity: twinkles[i].interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
                transform: [{ scale: twinkles[i].interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.1] }) }],
              }}
            >
              <Sparkle size={s.size} color={s.color} />
            </Animated.View>
          ))}
        </Animated.View>
      </Animated.View>

      <Animated.View style={[styles.wordmark, { top: insets.top + 32 }, wordmarkStyle]}>
        <Wordmark size={40} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primaryDeep, overflow: "hidden" },
  wordmark: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  band: { position: "absolute", borderRadius: 999, transform: [{ rotate: TRAIL_ANGLE }] },
  streak: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    transform: [{ rotate: TRAIL_ANGLE }],
  },
});
