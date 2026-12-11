import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KiloHead } from "@/components/mascot/KiloHead";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, typography } from "@/theme/tokens";

/** Placeholder: BandUp Pro paywall comes in Step 4. */
export default function PaywallRoute() {
  const insets = useSafeAreaInsets();
  const targetBand = useOnboardingStore((s) => s.targetBand);
  return (
    <View className="flex-1 items-center justify-center bg-canvas px-5" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <KiloHead width={120} />
      <Text style={[typography.h1, { color: colors.textPrimary, marginTop: 24, textAlign: "center" }]}>BandUp Pro</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: 8, textAlign: "center" }]}>
        Your Band {targetBand.toFixed(1)} plan and the paywall arrive in Step 4.
      </Text>
      <Pressable onPress={() => router.back()} className="mt-8 rounded-pill border border-line bg-surface px-6 py-3" accessibilityRole="button">
        <Text style={[typography.button, { color: colors.textPrimary, fontSize: 16 }]}>Back</Text>
      </Pressable>
    </View>
  );
}
