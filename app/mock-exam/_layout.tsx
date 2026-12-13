import { Stack } from "expo-router";
import { ProGate } from "@/components/ProGate";
import { colors } from "@/theme/tokens";

/** Full Timed Mock Exam. Behind ProGate like the main tabs. */
export default function MockExamLayout() {
  return (
    <ProGate>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sheet }, animation: "slide_from_right", gestureEnabled: false }} />
    </ProGate>
  );
}
