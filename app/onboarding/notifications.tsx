import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { BellIcon } from "@/components/icons";
import { KiloHead } from "@/components/mascot/KiloHead";
import { OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts, shadows, typography } from "@/theme/tokens";

/**
 * Asks for notification permission. Never throws: Expo Go and older Android
 * versions can reject parts of this, and the flow must carry on regardless.
 */
async function requestNotificationPermission(): Promise<boolean> {
  try {
    const Notifications = await import("expo-notifications");
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("reminders", {
        name: "Study reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const result = await Notifications.requestPermissionsAsync();
    return result.granted;
  } catch (error) {
    console.warn("Notification permission request failed", error);
    return false;
  }
}

export default function NotificationsStep() {
  const targetBand = useOnboardingStore((s) => s.targetBand);
  const setNotificationsEnabled = useOnboardingStore((s) => s.setNotificationsEnabled);
  const [busy, setBusy] = useState(false);

  const allow = async () => {
    if (busy) return;
    setBusy(true);
    const granted = await requestNotificationPermission();
    setNotificationsEnabled(granted);
    setBusy(false);
    router.replace("/diagnostic");
  };

  const skip = () => {
    setNotificationsEnabled(false);
    router.replace("/diagnostic");
  };

  return (
    <OnboardingLayout
      step={5}
      scroll={false}
      footer={
        <>
          <Button label="Allow notifications" onPress={allow} testID="notifications-allow" />
          <Button label="No thanks" variant="secondary" onPress={skip} testID="notifications-skip" />
        </>
      }
    >
      <View style={styles.center}>
        <View style={styles.preview}>
          <KiloHead width={132} />
          <View style={[styles.card, shadows.card]} accessible accessibilityLabel={`Example reminder: You're 1 step from Band ${targetBand.toFixed(1)}!`}>
            <View style={styles.bell}>
              <BellIcon size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  You&apos;re 1 step from Band {targetBand.toFixed(1)}!
                </Text>
                <Text style={styles.now}>now</Text>
              </View>
              <Text style={styles.cardBody}>Your 5-min IELTS Speaking drill is ready{"—"}keep your 14-day streak alive.</Text>
            </View>
          </View>
        </View>

        <View style={{ gap: 12 }}>
          <Text style={[typography.h1, styles.title]}>Reach your target band with reminders</Text>
          <Text style={[typography.body, styles.subtitle]}>
            Allow notifications to stay motivated, protect your daily streak, and get instant AI score alerts.
          </Text>
        </View>
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", gap: 64, paddingBottom: 120 },
  preview: { alignItems: "center" },
  card: {
    marginTop: -30,
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 16,
  },
  bell: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { flexShrink: 1, fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.textPrimary },
  now: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.textSubtle },
  cardBody: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  title: { color: colors.textPrimary, textAlign: "center", paddingHorizontal: 12 },
  subtitle: { color: colors.textMuted, textAlign: "center" },
});
