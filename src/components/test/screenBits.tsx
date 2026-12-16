import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { Critter } from "@/components/cast/Critter";
import { useRoadmapStore } from "@/store/useRoadmapStore";
import { colors, fonts } from "@/theme/tokens";

/** Marks the Home path task done when the test was opened from its Start button. */
export function finishRoadmap(roadmap: string | undefined) {
  const index = Number(roadmap);
  if (roadmap != null && roadmap !== "" && Number.isInteger(index) && index >= 0 && index < 3) useRoadmapStore.getState().markDone(index);
}

export function MissingTest({ title = "This test isn't available", body = "It may have been removed, or your plan doesn't include it yet." }: { title?: string; body?: string } = {}) {
  return (
    <View style={styles.root}>
      <Critter who="kilo" size={110} mood="sad" enter />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      <View style={{ alignSelf: "stretch" }}>
        <Button label="Browse all tests" onPress={() => router.replace("/practice/all-tests")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: colors.sheet },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, textAlign: "center" },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: "center", marginBottom: 8 },
});
