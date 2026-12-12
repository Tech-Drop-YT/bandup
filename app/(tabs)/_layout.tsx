import { Tabs } from "expo-router/js-tabs";
import { ProGate } from "@/components/ProGate";
import { TabBar } from "@/components/tabs/TabBar";
import { colors } from "@/theme/tokens";

/** Main app: Home, Practice Hub, Progress, Profile. Nothing is free, so every tab sits behind ProGate. */
export default function TabsLayout() {
  return (
    <ProGate>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.sheet } }}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="practice" />
        <Tabs.Screen name="progress" />
        <Tabs.Screen name="profile" />
      </Tabs>
    </ProGate>
  );
}
