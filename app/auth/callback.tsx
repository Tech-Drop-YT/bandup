import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { goAfterAuth } from "@/lib/afterAuth";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";
import { colors } from "@/theme/tokens";

/**
 * Landing route for bandup://auth/callback. Usually the in-app browser hands the
 * URL straight back to signInWithGoogle; this catches the cases where Android
 * opens the app from the deep link instead (and the web redirect).
 */
export default function AuthCallbackRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  useEffect(() => {
    let active = true;
    (async () => {
      const sb = getSupabase();
      if (sb && typeof code === "string") {
        const { data, error } = await sb.auth.exchangeCodeForSession(code);
        if (error) console.warn("[auth] code exchange failed", error.message);
        else await useAuthStore.getState().syncSession(data.session);
      }
      if (!active) return;
      if (useAuthStore.getState().session) await goAfterAuth();
      else router.replace("/(auth)/login");
    })();
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
