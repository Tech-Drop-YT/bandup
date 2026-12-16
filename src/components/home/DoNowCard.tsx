import { StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Button } from "@/components/Button";
import { Tap } from "@/components/Tap";
import { Critter } from "@/components/cast/Critter";
import { icon, type PathIcon } from "@/components/tabs/pathIcons";
import { colors, fonts } from "@/theme/tokens";

export type DoNow = {
  /** "next" = the one thing to do now; "done" = today's plan is finished. */
  state: "next" | "done";
  kicker: string;
  title: string;
  reason: string;
  iconName: PathIcon;
  tint: string;
  cta: string;
  onPress: () => void;
  secondary?: { label: string; onPress: () => void };
};

/** "Do this now": the single next step, why it was picked for you, and one big button. */
export function DoNowCard({ item }: { item: DoNow }) {
  const done = item.state === "done";
  return (
    <View style={styles.lip}>
      <View style={styles.card}>
        <View style={styles.row}>
          {done ? (
            <Critter who="kilo" size={74} mood="cheer" gesture="cheer" enter />
          ) : (
            <View style={[styles.tile, { backgroundColor: item.tint }]}>
              <SvgXml xml={icon(item.iconName, "#FFFFFF", 26, 2.2)} width={26} height={26} />
            </View>
          )}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.kicker, done && { color: colors.successDeep }]}>{item.kicker}</Text>
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.reason} numberOfLines={4}>
              {item.reason}
            </Text>
          </View>
        </View>
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            <Button label={item.cta} onPress={item.onPress} />
          </View>
          {item.secondary ? (
            <Tap onPress={item.secondary.onPress} accessibilityRole="button" style={({ pressed }) => [styles.second, { opacity: pressed ? 0.7 : 1 }]}>
              <Text style={styles.secondText}>{item.secondary.label}</Text>
            </Tap>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lip: { marginHorizontal: 20, marginTop: 14, borderRadius: 24, backgroundColor: colors.track, paddingBottom: 3 },
  card: { borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.track, padding: 16, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  tile: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  kicker: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.8, color: colors.primary },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 23, color: colors.ink },
  reason: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  second: { height: 50, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  secondText: { fontFamily: fonts.heading, fontSize: 15, color: colors.primary },
});
