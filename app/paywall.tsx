import { useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Redirect, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { BoltIcon, CloseIcon, MicIcon, StarsIcon, TestsIcon } from "@/components/icons";
import { PAYWALL_FEATURES, PLANS, type Plan, type PlanId } from "@/content/paywall";
import { PAYWALL_ENABLED } from "@/config/flags";
import { purchasePlan, restorePurchases, setDevAccess, useProAccess } from "@/lib/revenuecat";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts, radius, shadows } from "@/theme/tokens";

/** paywall-students.jpg is pre-cropped to the Figma fill crop (1170x678). */
const HERO_ASPECT = 678 / 1170;
/** Figma: the sheet starts 160pt down a 390pt-wide frame. */
const SHEET_TOP_RATIO = 160 / 390;
const SHEET_RADIUS = 28;

const FEATURE_ICONS = {
  stars: StarsIcon,
  mic: MicIcon,
  tests: TestsIcon,
  bolt: BoltIcon,
} as const;

function PlanCard({ plan, selected, onPress }: { plan: Plan; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${plan.title}, ${plan.price}`}
      style={{
        marginTop: plan.badge ? 10 : 0,
        borderRadius: 20,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.borderSelected : colors.border,
        backgroundColor: colors.surface,
        paddingHorizontal: 16,
        paddingTop: 18,
        paddingBottom: 14,
      }}
    >
      {plan.badge ? (
        <View
          style={{
            position: "absolute",
            top: -11,
            left: 14,
            backgroundColor: colors.borderSelected,
            borderRadius: radius.pill,
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}
        >
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.white }}>{plan.badge}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontFamily: fonts.bodySemibold, fontSize: 17, color: colors.textPrimary }}>{plan.title}</Text>
        <Text style={{ fontFamily: fonts.bodySemibold, fontSize: 18, color: selected ? colors.textPrimary : colors.textBody }}>{plan.price}</Text>
      </View>
      <View style={{ height: 1, borderTopWidth: 1, borderStyle: "dashed", borderColor: colors.border, marginVertical: 10 }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: fonts.bodySemibold, fontSize: 13, color: colors.textPrimary }}>{plan.subtitleLeft}</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted }}>{plan.subtitleRight}</Text>
      </View>
    </Pressable>
  );
}

/** While the paywall is paused (PAYWALL_ENABLED = false) this route sends people on instead. */
export default function PaywallRoute() {
  const isSignedIn = useAuthStore((s) => s.session != null);
  if (!PAYWALL_ENABLED) return <Redirect href={isSignedIn ? "/home" : "/(auth)/signup"} />;
  return <PaywallScreen />;
}

/** BandUp Pro paywall (Figma 1:2155). */
function PaywallScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const heroHeight = width * HERO_ASPECT;
  const sheetTop = width * SHEET_TOP_RATIO;
  const targetBand = useOnboardingStore((s) => s.targetBand);
  const isSignedIn = useAuthStore((s) => s.session != null);
  const [planId, setPlanId] = useState<PlanId>("trial");
  const [busy, setBusy] = useState(false);
  const { hasAccess, devAccess } = useProAccess();
  const plan = PLANS.find((p) => p.id === planId) ?? PLANS[0];

  // Nothing is free: without a live plan there is no Home to close back to.
  const close = () => (router.canGoBack() ? router.back() : router.replace(isSignedIn && hasAccess ? "/home" : "/welcome"));

  async function onContinue() {
    // A guest creates an account first so the trial and their onboarding answers attach to it.
    // After sign-up the Home gate brings them back here to start the trial.
    if (!isSignedIn) {
      router.push({ pathname: "/(auth)/signup", params: { plan: planId } });
      return;
    }
    setBusy(true);
    const result = await purchasePlan(planId);
    setBusy(false);
    if (result.ok) router.replace("/home");
    else if (!result.cancelled) Alert.alert("BandUp Pro", result.message);
  }

  async function onRestore() {
    setBusy(true);
    const result = await restorePurchases();
    setBusy(false);
    if (result.ok) router.replace("/home");
    else Alert.alert("Restore purchases", result.message);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.paywallCanvas }}>
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ height: heroHeight }}>
          <Image source={require("../assets/images/paywall-students.jpg")} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={{
              position: "absolute",
              left: 20,
              top: insets.top + 12,
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: colors.surface,
              alignItems: "center",
              justifyContent: "center",
              ...shadows.soft,
              shadowOpacity: 0.1,
            }}
          >
            <CloseIcon size={16} />
          </Pressable>
        </View>

        <View
          style={{
            flex: 1,
            marginTop: sheetTop - heroHeight,
            backgroundColor: colors.sheet,
            borderTopLeftRadius: SHEET_RADIUS,
            borderTopRightRadius: SHEET_RADIUS,
            paddingHorizontal: 20,
            paddingTop: 22,
          }}
        >
          <Text style={{ fontFamily: fonts.headingHeavy, fontSize: 26, lineHeight: 33, color: colors.textPrimary, textAlign: "center" }}>
            Confidently hit your{"\n"}
            <Text style={{ color: colors.primary }}>Band {targetBand.toFixed(1)}+</Text> goal faster!
          </Text>

          <View style={{ marginTop: 18, backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 6 }}>
            {PAYWALL_FEATURES.map((f) => {
              const Icon = FEATURE_ICONS[f.icon];
              return (
                <View key={f.text} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 9 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" }}>
                    <Icon size={16} color={colors.primary} />
                  </View>
                  <Text style={{ flex: 1, marginLeft: 12, fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 19, color: colors.textPrimary }}>{f.text}</Text>
                </View>
              );
            })}
          </View>

          <View accessibilityRole="radiogroup" style={{ marginTop: 18, gap: 12 }}>
            {PLANS.map((p) => (
              <PlanCard key={p.id} plan={p} selected={p.id === planId} onPress={() => setPlanId(p.id)} />
            ))}
          </View>

          <View style={{ flex: 1, minHeight: 20 }} />
          <Button label={busy ? "Please wait…" : plan.cta} onPress={onContinue} disabled={busy} testID="paywall-cta" />
          <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 14, paddingBottom: insets.bottom + 12 }}>
            {["Terms of use", "Privacy Policy", "Restore"].map((label, i) => (
              <View key={label} style={{ flexDirection: "row" }}>
                {i > 0 ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginHorizontal: 6 }}>·</Text> : null}
                {/* GUESS: Terms and Privacy have no targets yet. */}
                <Pressable accessibilityRole="link" hitSlop={6} onPress={label === "Restore" ? onRestore : undefined} disabled={busy}>
                  <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textMuted }}>{label}</Text>
                </Pressable>
              </View>
            ))}
          </View>
          {__DEV__ ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const next = devAccess === "pro" ? "auto" : "pro";
                setDevAccess(next);
                if (next === "pro") router.replace("/home");
              }}
              style={{ alignSelf: "center", marginTop: -4, marginBottom: insets.bottom + 12, paddingHorizontal: 12, paddingVertical: 6 }}
            >
              <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textMuted }}>
                DEV: {devAccess === "pro" ? "Pro unlocked (tap to use real entitlement)" : "Unlock all screens"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
