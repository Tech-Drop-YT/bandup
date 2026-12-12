import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { PAYWALL_ENABLED } from "@/config/flags";
import { useProAccess } from "@/lib/revenuecat";
import { useAuthStore } from "@/store/useAuthStore";
import { colors } from "@/theme/tokens";

/**
 * Wraps the main tabs (Home, Practice, Progress). Signed-out users go to Welcome; signed-in
 * users without a live 3-day trial or Pro plan go to the BandUp Pro paywall.
 * Put it in the tabs layout (or around each tab screen) so every main route is covered.
 * While PAYWALL_ENABLED is false only the sign-in check applies; nobody is sent to the paywall.
 */
export function ProGate({ children }: { children: ReactNode }) {
  const authReady = useAuthStore((s) => s.initialized);
  const signedIn = useAuthStore((s) => s.session != null);
  const { ready, hasAccess } = useProAccess();

  if (!authReady || (signedIn && !ready)) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!PAYWALL_ENABLED) return signedIn ? <>{children}</> : <Redirect href="/welcome" />;
  if (!signedIn && !hasAccess) return <Redirect href="/welcome" />;
  if (!hasAccess) return <Redirect href="/paywall" />;
  return <>{children}</>;
}
