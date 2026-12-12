import { useEffect, useRef, useState } from "react";
import { Animated, FlatList, Image, Text, View, useWindowDimensions, type ImageSourcePropType, type ListRenderItem } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { useAppStore } from "@/store/useAppStore";
import { colors, typography } from "@/theme/tokens";

type Slide = {
  key: string;
  title: string;
  subtitle: string;
  /** Hero art exported from the Figma frame (photo, floating cards, flags, Kilo). */
  hero: ImageSourcePropType;
};

/** Figma frames 1:190, 1:247 and 1:314. */
const SLIDES: Slide[] = [
  {
    key: "ai-feedback",
    title: "Master IELTS. Hit\nyour target band.",
    subtitle: "AI examiner feedback for Writing & Speaking,\nplus targeted daily drills.",
    hero: require("../assets/welcome/hero-ai-feedback.png"),
  },
  {
    key: "listening",
    title: "Listen like it’s the\nreal test.",
    subtitle: "British, Australian and American accents.\nAudio plays once, just like exam day.",
    hero: require("../assets/welcome/hero-listening.png"),
  },
  {
    key: "visa-band",
    title: "Your band. Your visa.\nYour future.",
    subtitle: "Hit the score your university or visa needs,\nwith a daily plan built around your exam.",
    hero: require("../assets/welcome/hero-visa-band.png"),
  },
];

/** Figma measurements (390 wide frame). */
const HERO_W = 390;
const HERO_H = 441; // y 54 to 495
const DOT = 8;
const DOT_ACTIVE = 22;
const DOT_GAP = 6;
const PAGER_TO_TITLE = 14; // pager ends at 503, heading starts at 517
const TITLE_H = 68;
const TITLE_TO_BODY = 16;
const BODY_H = 44;
const BODY_TO_CTA = 24;
const CTA_H = 54 + 3 + 13 + 58 + 2; // two buttons, their lips and the 16px gap
/** Auto-advance to the next slide after this long on one slide, in ms. */
const AUTO_ADVANCE_MS = 3000;
const CONTENT_H = DOT + PAGER_TO_TITLE + TITLE_H + TITLE_TO_BODY + BODY_H + BODY_TO_CTA + CTA_H;

export default function WelcomeRoute() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const markWelcomeSeen = useAppStore((s) => s.markWelcomeSeen);
  const scrollX = useRef(new Animated.Value(0)).current;
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Carousel: move to the next slide every 3s (wrapping to the first); a swipe restarts the timer.
  useEffect(() => {
    if (dragging) return;
    const t = setTimeout(() => {
      const next = (index + 1) % SLIDES.length;
      listRef.current?.scrollToOffset({ offset: next * width, animated: true });
      setIndex(next);
    }, AUTO_ADVANCE_MS);
    return () => clearTimeout(t);
  }, [index, dragging, width]);

  // Figma: 45px from the secondary button lip to the bottom, with a 34px home indicator.
  const bottomPad = insets.bottom > 0 ? insets.bottom + 11 : 20;
  // Hero is full width like Figma; on short screens it shrinks so the CTAs still fit.
  const available = height - insets.top - CONTENT_H - bottomPad;
  const heroScale = Math.min(width / HERO_W, available / HERO_H);
  const heroW = HERO_W * heroScale;
  const heroH = HERO_H * heroScale;
  const slideH = heroH + DOT + PAGER_TO_TITLE + TITLE_H + TITLE_TO_BODY + BODY_H;

  const renderItem: ListRenderItem<Slide> = ({ item }) => (
    <View style={{ width, height: slideH }} accessible accessibilityLabel={`${item.title} ${item.subtitle}`.replace(/\n/g, " ")}>
      <Image source={item.hero} style={{ width: heroW, height: heroH, alignSelf: "center" }} resizeMode="contain" />
      <View style={{ marginTop: DOT + PAGER_TO_TITLE, paddingHorizontal: 20, alignItems: "center" }}>
        <Text style={[typography.h1, { color: colors.ink, textAlign: "center", height: TITLE_H }]}>{item.title}</Text>
        <Text style={[typography.body, { color: colors.textBody, textAlign: "center", marginTop: TITLE_TO_BODY }]}>{item.subtitle}</Text>
      </View>
    </View>
  );

  const go = (path: "/onboarding" | "/(auth)/login") => {
    markWelcomeSeen();
    router.push(path);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.sheet, paddingTop: insets.top }}>
      <StatusBar style="dark" />

      <View style={{ height: slideH }}>
        <Animated.FlatList
          ref={listRef}
          data={SLIDES}
          keyExtractor={(s) => s.key}
          renderItem={renderItem}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => setDragging(true)}
          onScrollEndDrag={() => setDragging(false)}
          onMomentumScrollEnd={(e) => {
            setDragging(false);
            setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
          }}
        />

        {/* Pager: the active dot stretches into a blue pill */}
        <View pointerEvents="none" style={{ position: "absolute", top: heroH, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: DOT_GAP }}>
          {SLIDES.map((s, i) => {
            const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
            return (
              <Animated.View
                key={s.key}
                style={{
                  height: DOT,
                  borderRadius: DOT / 2,
                  width: scrollX.interpolate({ inputRange, outputRange: [DOT, DOT_ACTIVE, DOT], extrapolate: "clamp" }),
                  backgroundColor: scrollX.interpolate({
                    inputRange,
                    outputRange: ["rgba(47,107,255,0.21)", colors.primary, "rgba(47,107,255,0.21)"],
                    extrapolate: "clamp",
                  }),
                }}
              />
            );
          })}
        </View>
      </View>

      {/* Sticky CTAs, identical on every slide */}
      <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 20, paddingTop: BODY_TO_CTA, paddingBottom: bottomPad, gap: 13 }}>
        <Button label="Start 3-Day Free Trial" onPress={() => go("/onboarding")} testID="cta-trial" />
        <Button label="I already have an account" variant="secondary" onPress={() => go("/(auth)/login")} testID="cta-login" />
      </View>
    </View>
  );
}
