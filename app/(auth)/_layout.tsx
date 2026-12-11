import { Stack } from "expo-router";
import { colors } from "@/theme/tokens";

export default function AuthLayoutRoute() {
  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: colors.surface } }} />;
}
