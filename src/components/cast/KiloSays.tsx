import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, fonts } from "@/theme/tokens";
import { Critter } from "./Critter";
import type { CastId, Gesture, Mood } from "./cast";

type Props = {
  text: string;
  mood?: Mood;
  gesture?: Gesture;
  who?: CastId;
  size?: number;
  /** "row": character left, bubble right. "stack": bubble above a centred character. */
  layout?: "row" | "stack";
  style?: StyleProp<ViewStyle>;
};

/** A cast member reacting with a speech bubble: results, empty states, celebrations. */
export function KiloSays({ text, mood = "happy", gesture = "none", who = "kilo", size = 84, layout = "row", style }: Props) {
  if (layout === "stack") {
    return (
      <View style={[{ alignItems: "center", gap: 4 }, style]} accessible accessibilityLabel={text}>
        <View style={[styles.bubble, { alignSelf: "center" }]}>
          <Text style={[styles.text, { textAlign: "center" }]}>{text}</Text>
        </View>
        <View style={styles.tailDown} />
        <Critter who={who} size={size} mood={mood} gesture={gesture} enter />
      </View>
    );
  }
  return (
    <View style={[styles.row, style]} accessible accessibilityLabel={text}>
      <Critter who={who} size={size} mood={mood} gesture={gesture} enter />
      <View style={styles.bubbleWrap}>
        <View style={styles.tail} />
        <View style={[styles.bubble, { flex: 1 }]}>
          <Text style={styles.text}>{text}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  bubbleWrap: { flex: 1, flexDirection: "row", alignItems: "center", marginBottom: 20 },
  tail: { width: 14, height: 14, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }], marginRight: -8, borderRadius: 3, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: colors.track },
  tailDown: { width: 14, height: 14, backgroundColor: colors.surface, transform: [{ rotate: "45deg" }], marginTop: -12, borderRadius: 3, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.track },
  bubble: { backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.track, maxWidth: 320 },
  text: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 21, color: colors.ink },
});
