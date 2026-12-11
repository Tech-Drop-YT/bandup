import { Stack } from "expo-router";
import { colors } from "@/theme/tokens";

export default function DiagnosticLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "fade",
        gestureEnabled: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
