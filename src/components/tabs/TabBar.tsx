import { Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SvgXml } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { TAB_ICONS, tint } from "@/components/tabs/tabIcons";
import { colors } from "@/theme/tokens";

const TABS: Record<string, { label: string; icon: keyof typeof TAB_ICONS }> = {
  home: { label: "Home", icon: "homeOutline" },
  practice: { label: "Practice", icon: "practice" },
  progress: { label: "Progress", icon: "progress" },
  profile: { label: "Profile", icon: "profile" },
};

const INACTIVE = "#64748B";
/** Scroll views on the tabs leave this much room at the bottom so content clears the pill. */
export const TAB_BAR_SPACE = 120;

/**
 * Floating white pill tab bar: the active tab sits in a solid #2F6BFF pill with a white icon,
 * the others are slate outline icons. A soft fade behind it lets content scroll underneath.
 */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 12) + 4;
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <LinearGradient
        colors={["rgba(242,245,250,0)", "rgba(242,245,250,0.92)", colors.sheet]}
        locations={[0, 0.55, 1]}
        style={[styles.fade, { height: 66 + bottom + 40 }]}
        pointerEvents="none"
      />
      <View style={[styles.pill, { marginBottom: bottom }]}>
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          return (
            <Pressable
              key={route.key}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              hitSlop={4}
              style={styles.tab}
            >
              <View style={[styles.active, { backgroundColor: focused ? colors.primary : "transparent" }]}>
                <SvgXml xml={tint(TAB_ICONS[tab.icon], focused ? "#FFFFFF" : INACTIVE)} width={22} height={22} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0 },
  pill: {
    height: 66,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    borderRadius: 33,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  tab: { width: 58, height: 54, alignItems: "center", justifyContent: "center" },
  // Explicit circle (not a stretched pill) so the active tab never renders as a square.
  active: { width: 54, height: 54, borderRadius: 27, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
