import { Pressable, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { TAB_ICONS, tint } from "@/components/tabs/tabIcons";
import { colors, fonts } from "@/theme/tokens";

const TABS: Record<string, { label: string; icon: keyof typeof TAB_ICONS; activeIcon?: keyof typeof TAB_ICONS }> = {
  home: { label: "Home", icon: "homeOutline", activeIcon: "home" },
  practice: { label: "Practice", icon: "practice" },
  progress: { label: "Progress", icon: "progress" },
  profile: { label: "Profile", icon: "profile" },
};

/** Figma "Tab bar (docked)" (Home 1:2361): white bar, 56x30 pill indicator, Nunito 14 labels. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const color = focused ? colors.primary : colors.textSubtle;
        const iconColor = focused ? colors.primary : colors.textSecondary;
        const icon = focused && tab.activeIcon ? tab.activeIcon : tab.icon;
        const onPress = () => {
          if (!focused) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            style={styles.tab}
          >
            <View style={[styles.indicator, focused && { backgroundColor: colors.primaryTint }]}>
              <SvgXml xml={tint(TAB_ICONS[icon], iconColor)} width={22} height={22} />
            </View>
            <Text style={[styles.label, { color }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    paddingTop: 8,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: colors.chip,
  },
  tab: { flex: 1, alignItems: "center", gap: 4 },
  indicator: { width: 56, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18 },
});
