import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { BadgeTone } from "@/lib/badges";
import { badgeTones, colors, fonts } from "@/theme/tokens";

/** A round medal with a ribbon. Locked medals are grey with the glyph faded. */
export function Medal({ tone, glyph, size = 72, locked = false }: { tone: BadgeTone; glyph: string; size?: number; locked?: boolean }) {
  const [face, rim, ribbon] = locked ? [colors.chip, colors.track, colors.chip] : badgeTones[tone];
  const s = size / 72;
  const fontSize = (glyph.length >= 3 ? 17 : glyph.length === 2 ? 21 : 25) * s;
  return (
    <View style={{ width: size, height: size * 1.08 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size * 1.08} viewBox="0 0 72 78">
        {/* Ribbon tails */}
        <Path d="M22 44 L14 74 L24 68 L30 76 L36 50 Z" fill={locked ? colors.track : rim} opacity={locked ? 1 : 0.9} />
        <Path d="M50 44 L58 74 L48 68 L42 76 L36 50 Z" fill={locked ? colors.track : rim} opacity={locked ? 1 : 0.9} />
        {/* Rim with a darker lip under it */}
        <Circle cx={36} cy={33} r={29} fill={rim} />
        <Circle cx={36} cy={31} r={29} fill={face} />
        <Circle cx={36} cy={31} r={21} fill="none" stroke={locked ? colors.track : ribbon} strokeWidth={2.5} opacity={locked ? 1 : 0.55} />
        {/* Shine */}
        {locked ? null : <Path d="M17 22 A21 21 0 0 1 32 10" stroke={colors.white} strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.45} />}
      </Svg>
      <View style={[styles.glyphBox, { height: 62 * s }]}>
        <Text
          style={[
            styles.glyph,
            {
              fontSize,
              lineHeight: fontSize * 1.15,
              color: locked ? colors.placeholder : colors.white,
            },
          ]}
        >
          {glyph}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  glyphBox: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { fontFamily: fonts.brand, textAlign: "center" },
});
