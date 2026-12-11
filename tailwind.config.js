const { colors, radius } = require("./src/theme/tokens.json");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: colors.primary,
          dark: colors.primaryDark,
          deep: colors.primaryDeep,
        },
        ink: colors.textPrimary,
        muted: colors.textMuted,
        canvas: colors.background,
        surface: colors.surface,
        line: colors.border,
        accent: colors.accentYellow,
      },
      borderRadius: {
        card: `${radius.card}px`,
        pill: `${radius.pill}px`,
      },
      fontFamily: {
        brand: ["Fredoka_600SemiBold"],
        heading: ["Nunito_700Bold"],
        "heading-x": ["Nunito_800ExtraBold"],
        body: ["Inter_400Regular"],
        "body-medium": ["Inter_500Medium"],
        "body-semibold": ["Inter_600SemiBold"],
      },
    },
  },
  plugins: [],
};
