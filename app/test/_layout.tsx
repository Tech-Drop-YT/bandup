import { Stack } from "expo-router";
import { ProGate } from "@/components/ProGate";
import { colors } from "@/theme/tokens";

/** Practice test flows and reports. Behind ProGate like the main tabs (nothing is free). */
export default function TestLayout() {
  return (
    <ProGate>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sheet }, animation: "slide_from_right", gestureEnabled: false }} />
    </ProGate>
  );
}
