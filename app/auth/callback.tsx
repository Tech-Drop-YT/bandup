import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { goAfterAuth } from "@/lib/afterAuth";
import { completeOAuth, parseAuthCallbackUrl, type AuthCallbackParams } from "@/lib/oauthCallback";
import { useAuthStore } from "@/store/useAuthStore";
import { colors } from "@/theme/tokens";

/**
 * Waits a moment for a session the in-app browser flow may be applying at the same time, and
 * for its profile, so the paywall check after sign-in sees the account's server plan.
 */
async function waitForSession(ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const { session, profile } = useAuthStore.getState();
    if (session && profile?.id === session.user.id) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return Boolean(useAuthStore.getState().session);
}

/**
 * Landing route for the Google sign-in redirect (bandup://auth/callback in builds,
 * exp://…/--/auth/callback in Expo Go, and the web redirect). Usually the in-app browser
 * hands the URL straight back to signInWithGoogle; this catches the cases where Android
 * opens the app from the deep link instead. Reads ?code= (PKCE) or #access_token= (implicit).
 */
export default function AuthCallbackRoute() {
  const params = useLocalSearchParams<{ code?: string; access_token?: string; refresh_token?: string; error_description?: string }>();
  const url = Linking.useURL();

  useEffect(() => {
    let active = true;
    (async () => {
      // Query params come from the router; hash tokens only exist on the raw URL.
      const fromUrl: AuthCallbackParams = url ? parseAuthCallbackUrl(url) : {};
      const merged: AuthCallbackParams = {
        code: typeof params.code === "string" ? params.code : fromUrl.code,
        access_token: typeof params.access_token === "string" ? params.access_token : fromUrl.access_token,
        refresh_token: typeof params.refresh_token === "string" ? params.refresh_token : fromUrl.refresh_token,
        error_description: typeof params.error_description === "string" ? params.error_description : fromUrl.error_description,
      };
      try {
        // Never spin forever: a stuck network call gives up after 20 s and falls through below.
        await Promise.race([
          (async () => {
            const session = await completeOAuth(merged);
            if (session) await useAuthStore.getState().syncSession(session);
          })(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out")), 20000)),
        ]);
      } catch (err) {
        console.warn("[auth] callback sign-in failed", (err as Error).message);
      }
      const signedIn = await waitForSession(10000);
      if (!active) return;
      // Home sits behind ProGate, which sends anyone without a trial or Pro plan to the paywall.
      if (signedIn) await goAfterAuth();
      else router.replace("/(auth)/login");
    })();
    return () => {
      active = false;
    };
  }, [params.code, params.access_token, params.refresh_token, params.error_description, url]);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}
