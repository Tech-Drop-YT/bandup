import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Button } from "@/components/Button";
import { OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { BELL_SVG, KILO_BUST_SVG } from "@/components/onboarding/notificationArt";
import { goAfterRemindersStep } from "@/lib/afterAuth";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

/**
 * Asks for notification permission. Never throws: Expo Go and older Android
 * versions can reject parts of this, and the flow must carry on regardless.
 */
async function requestNotificationPermission(): Promise<boolean> {
  try {
    const Notifications = await import("expo-notifications");
    if (Platform.OS === "android") {
      // Expo Go on Android can throw a NullPointerException here. The channel is
      // optional, so a failure must never stop the permission prompt below.
      try {
        await Notifications.setNotificationChannelAsync("reminders", {
          name: "Study reminders",
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      } catch (error) {
        console.warn("Could not create the reminders channel", error);
      }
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

/**
 * Figma 1:2230 "Notifications · Reminders". Shown right after sign up / log in
 * (see src/lib/afterAuth.ts), and skipped when notifications are already allowed.
 */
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
    void goAfterRemindersStep();
  };

  const skip = () => {
    setNotificationsEnabled(false);
    void goAfterRemindersStep();
  };

  return (
    <OnboardingLayout
      step={1}
      percentOverride={10}
      onBack={skip}
      scroll={false}
      gutter={20}
      footer={
        <>
          <Button label="Allow notifications" onPress={allow} testID="notifications-allow" />
          <Button label="No thanks" variant="secondary" onPress={skip} testID="notifications-skip" />
        </>
      }
    >
      <View style={styles.content}>
        <View style={styles.preview}>
          <SvgXml xml={KILO_BUST_SVG} width={112} height={124} />
          <View style={styles.card} accessible accessibilityLabel={`Example reminder: You're 1 step from Band ${targetBand.toFixed(1)}!`}>
            <View style={styles.bell}>
              <SvgXml xml={BELL_SVG} width={32} height={32} />
            </View>
            <View style={styles.cardText}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  You&apos;re 1 step from Band {targetBand.toFixed(1)}!
                </Text>
                <Text style={styles.now}>now</Text>
              </View>
              <Text style={styles.cardBody}>Your 5-min IELTS Speaking drill is ready keep your 14-day streak alive.</Text>
            </View>
          </View>
        </View>

        <View style={styles.copy}>
          <Text style={styles.title}>Reach your target band{"\n"}with reminders</Text>
          <Text style={styles.subtitle}>
            Allow notifications to stay motivated, protect your daily streak, and get instant AI score alerts.
          </Text>
        </View>
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  content: { gap: 81 },
  preview: { alignItems: "center" },
  card: {
    marginTop: -46,
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 16,
  },
  bell: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.sheet, alignItems: "center", justifyContent: "center" },
  cardText: { flex: 1, gap: 4 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { flexShrink: 1, fontFamily: fonts.heading, fontSize: 16, lineHeight: 18, color: colors.ink },
  now: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, letterSpacing: -0.24, color: colors.textSubtle },
  cardBody: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, letterSpacing: -0.24, color: colors.textSecondary },
  copy: { gap: 12 },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28, color: colors.ink, textAlign: "center" },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, letterSpacing: -0.32, color: colors.textSecondary, textAlign: "center" },
});
