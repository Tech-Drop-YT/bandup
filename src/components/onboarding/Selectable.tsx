import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { borders, colors, fonts, radius } from "@/theme/tokens";

/** Radio circle: outlined when idle, filled dot when selected. */
export function Radio({ selected }: { selected: boolean }) {
  return (
    <View style={[styles.radio, { borderColor: selected ? colors.borderSelected : colors.track }]}>
      {selected ? <View style={styles.radioDot} /> : null}
    </View>
  );
}

type SelectableProps = {
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  /** "card" uses the 24px card radius; "pill" makes a fully rounded row. */
  shape?: "card" | "pill";
  children: React.ReactNode;
};

/**
 * White selectable surface. Selected = 1.5px #0F172A border; idle = 1.5px card border,
 * so the layout never shifts when the selection changes.
 */
export function Selectable({ selected, onPress, accessibilityLabel, style, shape = "card", children }: SelectableProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.surface,
        {
          borderRadius: shape === "pill" ? radius.pill : radius.card,
          borderColor: selected ? colors.borderSelected : colors.border,
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export type ChipTone = "orange" | "green" | "indigo" | "sky" | "yellow" | "blue" | "gray";

export const CHIP_TONES: Record<ChipTone, { bg: string; fg: string }> = {
  orange: { bg: "#FAD5A8", fg: "#0C0500" },
  green: { bg: "#D1FAE5", fg: "#047857" },
  indigo: { bg: "#D1D7FA", fg: "#041078" },
  sky: { bg: "#BAE6FD", fg: "#075985" },
  yellow: { bg: "#FEF3C7", fg: "#92400E" },
  blue: { bg: "#E4ECFF", fg: "#1A47CC" },
  gray: { bg: "#EBF0FA", fg: "#45506D" },
};

/** Small rounded status pill ("Recommended", "Fast track", ...). */
export function Pill({ label, tone, icon, size = "sm" }: { label: string; tone: ChipTone; icon?: React.ReactNode; size?: "sm" | "md" }) {
  const t = CHIP_TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg, paddingVertical: size === "md" ? 6 : 3, paddingHorizontal: size === "md" ? 12 : 9 }]}>
      {icon}
      <Text style={{ fontFamily: size === "md" ? fonts.heading : fonts.body, fontSize: size === "md" ? 16 : 12, lineHeight: size === "md" ? 18 : 16, color: t.fg }}>{label}</Text>
    </View>
  );
}

/** Grey feature chip with a dark icon circle ("Colleges", "Top Unis", ...). */
export function FeatureChip({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <View style={styles.feature}>
      <View style={styles.featureIcon}>{icon}</View>
      <Text style={styles.featureText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: colors.surface, borderWidth: borders.selected },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.borderSelected },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, alignSelf: "flex-start" },
  feature: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.chip,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingLeft: 2,
    paddingRight: 10,
  },
  featureIcon: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.textBody, alignItems: "center", justifyContent: "center" },
  featureText: { fontFamily: fonts.heading, fontSize: 12, color: colors.textBody },
});
