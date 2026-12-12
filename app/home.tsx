import { Image, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { KiloHead } from "@/components/mascot/KiloHead";
import { ProGate } from "@/components/ProGate";
import { useAuthStore } from "@/store/useAuthStore";
import { colors, fonts, typography } from "@/theme/tokens";

/** Home is a main tab: it needs a live 3-day trial or BandUp Pro. */
export default function HomeRoute() {
  return (
    <ProGate>
      <HomePlaceholder />
    </ProGate>
  );
}

/** Placeholder signed-in home (Figma Home 1:2280 comes in a later step). Lets you test sign-out. */
function HomePlaceholder() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const isLoading = useAuthStore((s) => s.isLoading);
  const name = profile?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "there";

  return (
    <View className="flex-1 items-center justify-center bg-canvas px-5" style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 20 }}>
      {profile?.avatar_url ? (
        <Image source={{ uri: profile.avatar_url }} style={{ width: 88, height: 88, borderRadius: 44 }} />
      ) : (
        <KiloHead width={120} />
      )}
      <Text style={[typography.h1, { color: colors.textPrimary, marginTop: 20, textAlign: "center" }]}>Hi, {name}</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: 8, textAlign: "center" }]}>
        {profile?.target_band ? `Target Band ${Number(profile.target_band).toFixed(1)} · ${profile.daily_minutes ?? "–"} min a day` : "Your home screen arrives in the next step."}
      </Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textSubtle, marginTop: 4 }}>{user?.email}</Text>
      <View style={{ width: "100%", marginTop: 32 }}>
        <Button
          label={isLoading ? "Signing out…" : "Sign out"}
          variant="secondary"
          disabled={isLoading}
          onPress={async () => {
            await signOut();
            router.replace("/welcome");
          }}
        />
      </View>
    </View>
  );
}
