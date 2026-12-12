import { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import Svg, { Path, SvgXml } from "react-native-svg";
import { KILO_SPLASH_SVG, SPARKLE_COLOR, SPARKLE_PATH } from "@/components/splash/splashArt";
import { useAuthStore } from "@/store/useAuthStore";

/** Time on the splash before moving on, in ms. */
const SPLASH_DURATION = 2200;

/** The Figma frame is 390 x 844; art positions below are Figma coordinates. */
const DESIGN_W = 390;
const DESIGN_H = 844;

/** Exported from Figma frame 1:155 (status bar, Kilo and sparkles left out so they can animate). */
const BACKGROUND = require("../assets/splash/splash-bg.jpg");

/** Render bounds of Kilo head (1:178) in the frame. */
const KILO_BOX = { x: 99.9, y: 319.9, w: 246.57, h: 210.91 };

const SPARKLES = [
  { x: 55.07, y: 319.9, size: 24.91, delay: 0 },
  { x: 328, y: 248, size: 22, delay: 350 },
  { x: 313.03, y: 528, size: 22, delay: 700 },
] as const;

export default function SplashRoute() {
  const { width } = useWindowDimensions();
  /** Figma px to device px. The art is pinned to the top, like the Figma frame. */
  const s = width / DESIGN_W;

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
  const kiloFloat = {
    transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -6 * s] }) }],
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Image source={BACKGROUND} style={{ position: "absolute", left: 0, top: 0, width, height: DESIGN_H * s }} resizeMode="stretch" />

      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", left: KILO_BOX.x * s, top: KILO_BOX.y * s, width: KILO_BOX.w * s, height: KILO_BOX.h * s },
          artStyle,
        ]}
      >
        <Animated.View style={kiloFloat}>
          <SvgXml xml={KILO_SPLASH_SVG} width={KILO_BOX.w * s} height={KILO_BOX.h * s} />
        </Animated.View>
      </Animated.View>

      {SPARKLES.map((p, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: p.x * s,
            top: p.y * s,
            width: p.size * s,
            height: p.size * s,
            opacity: twinkles[i].interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }),
            transform: [{ scale: twinkles[i].interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
          }}
        >
          <Svg width={p.size * s} height={p.size * s} viewBox="0 0 22 22">
            <Path d={SPARKLE_PATH} fill={SPARKLE_COLOR} />
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Matches the bottom of the Figma gradient, for screens taller than 390:844.
  root: { flex: 1, backgroundColor: "#0E1F78", overflow: "hidden" },
});
