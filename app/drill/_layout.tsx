import { Stack } from "expo-router";
import { ProGate } from "@/components/ProGate";
import { colors } from "@/theme/tokens";

/** Fix-it drill lessons. Behind ProGate like every practice flow (nothing is free). */
export default function DrillLayout() {
  return (
    <ProGate>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sheet }, animation: "slide_from_bottom", gestureEnabled: false }} />
    </ProGate>
  );
}
