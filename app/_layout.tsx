import "../global.css";

import { useEffect } from "react";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Fredoka_600SemiBold } from "@expo-google-fonts/fredoka";
import { Nunito_500Medium, Nunito_700Bold, Nunito_800ExtraBold } from "@expo-google-fonts/nunito";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { initEntitlements } from "@/lib/revenuecat";
import { prefetchListeningAudio } from "@/lib/listeningAudioCache";
import { useReminders } from "@/lib/useReminders";
import { useAuthStore } from "@/store/useAuthStore";
import { colors } from "@/theme/tokens";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_600SemiBold,
    Nunito_500Medium,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  const ready = fontsLoaded || fontError != null;

  // Kilo's study reminders: planned on the phone, re-planned whenever the app opens.
  useReminders();

  // Restore the saved Supabase session and start listening for sign-in changes.
  useEffect(() => {
    void useAuthStore.getState().init();
    // BandUp Pro / 3-day trial entitlement (RevenueCat, with the Supabase profile as fallback).
    void initEntitlements();
    // Download new human-voice Listening recordings in the background so Play starts instantly.
    void prefetchListeningAudio();
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "fade",
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(auth)" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
        <Stack.Screen name="onboarding" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="diagnostic" options={{ animation: "slide_from_right", gestureEnabled: false }} />
        <Stack.Screen name="paywall" options={{ animation: "slide_from_bottom" }} />
        <Stack.Screen name="practice/all-tests" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="practice/vault" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="test" options={{ animation: "slide_from_right", gestureEnabled: false }} />
        <Stack.Screen name="mock-exam" options={{ animation: "slide_from_bottom", gestureEnabled: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
