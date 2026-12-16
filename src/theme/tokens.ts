/**
 * BandUp design tokens: the single source of truth for colour, spacing,
 * radius and typography. Raw colour and radius values live in tokens.json so
 * tailwind.config.js (CommonJS) can share them with NativeWind classes.
 */
import raw from "./tokens.json";

export const colors = {
  ...raw.colors,
  white: "#FFFFFF",
  /** Royal Blue vertical gradient used on the splash screen. */
  splashGradient: [raw.colors.primary, raw.colors.primaryDark, raw.colors.primaryDeep] as const,
  /** Gradient for primary surfaces (#2F6BFF to #1D4ED8). */
  primaryGradient: [raw.colors.primary, raw.colors.primaryDark] as const,
} as const;

export const radius = raw.radius;

/** 4pt spacing scale. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
  /** Horizontal screen gutter. */
  gutter: 20,
} as const;

export const borders = {
  card: 1,
  selected: 1.5,
  button: 1.5,
} as const;

/** Font family names as registered by the @expo-google-fonts packages. */
export const fonts = {
  brand: "Fredoka_600SemiBold",
  headingMedium: "Nunito_500Medium",
  heading: "Nunito_700Bold",
  headingHeavy: "Nunito_800ExtraBold",
  body: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
  bodySemibold: "Inter_600SemiBold",
} as const;

export const typography = {
  wordmark: { fontFamily: fonts.brand, fontSize: 40, letterSpacing: -0.8 },
  h1: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28 },
  h2: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32 },
  bodySmall: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  button: { fontFamily: fonts.bodyMedium, fontSize: 18, lineHeight: 22 },
  label: { fontFamily: fonts.heading, fontSize: 11, lineHeight: 14 },
  caption: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 19 },
} as const;

export const shadows = {
  card: {
    shadowColor: "#1A3A8F",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  soft: {
    shadowColor: "#1A3A8F",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
} as const;

export const theme = { colors, radius, spacing, borders, fonts, typography, shadows } as const;
export type Theme = typeof theme;

/** Medal colours for milestone badges: [face, rim/shadow, ribbon]. */
export const badgeTones = {
  blue: [raw.colors.primary, raw.colors.primaryShadow, raw.colors.primaryTint],
  violet: ["#7C5CFF", "#5B3FD6", "#EDE8FF"],
  orange: ["#FF8A1F", "#D96A00", "#FFEBD6"],
  red: [raw.colors.error, raw.colors.errorDeep, raw.colors.errorTint],
  green: [raw.colors.success, raw.colors.successDeep, raw.colors.successTint],
  gold: [raw.colors.xpGold, raw.colors.xpGoldLip, raw.colors.warnTint],
} as const;
