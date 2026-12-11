import { useRef } from "react";
import { Animated, Text, View, useWindowDimensions, type ListRenderItem } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { AiFeedbackHero, HERO_H, HERO_W, HeroCanvas, ListeningHero, VisaBandHero } from "@/components/welcome/Heroes";
import { useAppStore } from "@/store/useAppStore";
import { colors, spacing, typography } from "@/theme/tokens";

type Slide = {
  key: string;
  title: string;
  subtitle: string;
  Hero: () => React.JSX.Element;
};

const SLIDES: Slide[] = [
  {
    key: "ai-feedback",
    title: "Master IELTS. Hit\nyour target band.",
    subtitle: "AI examiner feedback for Writing & Speaking,\nplus targeted daily drills.",
    Hero: AiFeedbackHero,
  },
  {
    key: "listening",
    title: "Listen like it’s the\nreal test.",
    subtitle: "British, Australian and American accents.\nAudio plays once, just like exam day.",
    Hero: ListeningHero,
  },
  {
    key: "visa-band",
    title: "Your band. Your visa.\nYour future.",
    subtitle: "Hit the score your university or visa needs,\nwith a daily plan built around your exam.",
    Hero: VisaBandHero,
  },
];

const HERO_TOP = 12;
const HERO_BOTTOM = 24;
const DOT = 8;
const DOT_ACTIVE = 22;
const DOTS_GAP = 14;
/** Rough height of the heading + subtitle block, used to size the hero. */
const TEXT_BLOCK = 34 * 2 + 16 + 22 * 2;
/** Two 57px buttons, the gap between them and the gap above them. */
const CTA_BLOCK = 57 * 2 + 16 + 24;

export default function WelcomeRoute() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const markWelcomeSeen = useAppStore((s) => s.markWelcomeSeen);
  const scrollX = useRef(new Animated.Value(0)).current;

  const available = height - insets.top - insets.bottom - 16 - CTA_BLOCK - TEXT_BLOCK - DOT - DOTS_GAP - HERO_TOP - HERO_BOTTOM;
  const heroScale = Math.max(0.6, Math.min(width / HERO_W, available / HERO_H));
  const heroHeight = HERO_H * heroScale;
  const dotsTop = HERO_TOP + heroHeight + HERO_BOTTOM;

  const renderItem: ListRenderItem<Slide> = ({ item }) => (
    <View style={{ width, overflow: "hidden" }} accessible accessibilityLabel={`${item.title} ${item.subtitle}`.replace(/\n/g, " ")}>
      <View style={{ paddingTop: HERO_TOP, paddingBottom: HERO_BOTTOM, alignItems: "center" }}>
        <HeroCanvas scale={heroScale}>
          <item.Hero />
        </HeroCanvas>
      </View>
      <View style={{ marginTop: DOT + DOTS_GAP, paddingHorizontal: spacing.gutter, gap: spacing.lg }}>
        <Text style={[typography.h1, { color: colors.textPrimary, textAlign: "center" }]}>{item.title}</Text>
        <Text style={[typography.body, { color: colors.textMuted, textAlign: "center" }]}>{item.subtitle}</Text>
      </View>
    </View>
  );

  const go = (path: "/onboarding" | "/(auth)/login") => {
    markWelcomeSeen();
    router.push(path);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <StatusBar style="dark" />

      <View style={{ flex: 1 }}>
        <Animated.FlatList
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
        />

        {/* Pager: the active dot stretches into a blue pill */}
        <View pointerEvents="none" style={{ position: "absolute", top: dotsTop, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 }}>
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
      <View style={{ paddingHorizontal: spacing.gutter, paddingTop: spacing.xxl, paddingBottom: insets.bottom + spacing.lg, gap: spacing.lg }}>
        <Button label="Start 3-Day Free Trial" onPress={() => go("/onboarding")} testID="cta-trial" />
        <Button label="I already have an account" variant="secondary" onPress={() => go("/(auth)/login")} testID="cta-login" />
      </View>
    </View>
  );
}

