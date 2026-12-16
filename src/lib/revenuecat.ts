/**
 * BandUp Pro entitlement (RevenueCat + Google Play).
 *
 * Nothing in BandUp is free: Home, Practice and Progress need a live 3-day trial or a
 * paid Pro plan. RevenueCat is the source of truth on device; public.users.plan_status
 * (kept in sync by the revenuecat-webhook Edge Function) is the fallback when RevenueCat
 * can't run (Expo Go, web) and the source of truth for the Edge Functions.
 *
 * Setup:
 * - EXPO_PUBLIC_REVENUECAT_ANDROID_KEY in .env (RevenueCat public SDK key, starts with goog_).
 * - RevenueCat entitlement "pro", current offering with packages $rc_three_month (3-day free
 *   trial, then PKR 3,500 / 3 months) and $rc_monthly (PKR 1,800 / month).
 * - Purchases need a development build (EAS). In Expo Go RevenueCat is skipped.
 *
 * Dev toggle (__DEV__ only): setDevAccess("pro" | "none" | "auto"), or
 * EXPO_PUBLIC_DEV_ACCESS=pro|none in .env for the starting value. It is ignored in release builds.
 */
import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import type { CustomerInfo, PurchasesPackage } from "react-native-purchases";
import { PAYWALL_ENABLED } from "@/config/flags";
import type { PlanId } from "@/content/paywall";
import { useAuthStore, type Profile } from "@/store/useAuthStore";

export const PRO_ENTITLEMENT_ID = "pro";

/** Which RevenueCat package each paywall plan buys. */
const PACKAGE_FOR_PLAN: Record<PlanId, { packageType: string; identifier: string }> = {
  trial: { packageType: "THREE_MONTH", identifier: "$rc_three_month" },
  monthly: { packageType: "MONTHLY", identifier: "$rc_monthly" },
};

export type PlanStatus = "trial" | "pro" | "expired";
export type DevAccess = "auto" | "pro" | "none";
type Source = "revenuecat" | "supabase" | "dev" | "none";

type EntitlementState = {
  /** False until the first check finishes; gates show a spinner meanwhile. */
  ready: boolean;
  status: PlanStatus;
  expiresAt: string | null;
  willRenew: boolean | null;
  source: Source;
  /** __DEV__ only. "auto" means use the real entitlement. */
  devAccess: DevAccess;
};

const DEV_ACCESS_KEY = "bandup.devAccess";

export const useEntitlementStore = create<EntitlementState>(() => ({
  ready: false,
  status: "expired",
  expiresAt: null,
  willRenew: null,
  source: "none",
  devAccess: "auto",
}));

/** True when the main tabs should open. */
export function hasProAccess(s: EntitlementState = useEntitlementStore.getState()): boolean {
  // Paywall paused: everyone is unlocked.
  if (!PAYWALL_ENABLED) return true;
  if (__DEV__ && s.devAccess !== "auto") return s.devAccess === "pro";
  return s.status === "trial" || s.status === "pro";
}

/** Hook for screens and gates: `{ ready, hasAccess, status }`. */
export function useProAccess() {
  const state = useEntitlementStore();
  return { ready: state.ready, hasAccess: hasProAccess(state), status: state.status, source: state.source, devAccess: state.devAccess };
}

// ---------------------------------------------------------------------------
// RevenueCat SDK (loaded lazily so web and Expo Go never touch the native module)
// ---------------------------------------------------------------------------

type PurchasesModule = typeof import("react-native-purchases").default;
let purchases: PurchasesModule | null = null;
let configured = false;
let currentAppUser: string | null = null;

function revenueCatKey(): string | undefined {
  if (Platform.OS === "android") return process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  if (Platform.OS === "ios") return process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
  return undefined;
}

/** RevenueCat runs only in a development or store build with a key set. */
export function isRevenueCatAvailable(): boolean {
  if (Platform.OS === "web") return false;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false; // Expo Go
  return Boolean(revenueCatKey());
}

async function sdk(): Promise<PurchasesModule | null> {
  if (!isRevenueCatAvailable()) return null;
  if (!purchases) {
    const mod = await import("react-native-purchases");
    purchases = mod.default;
  }
  return purchases;
}

function fromCustomerInfo(info: CustomerInfo): Pick<EntitlementState, "status" | "expiresAt" | "willRenew"> {
  const ent = info.entitlements.active[PRO_ENTITLEMENT_ID] ?? info.entitlements.active.trial;
  if (!ent?.isActive) return { status: "expired", expiresAt: null, willRenew: null };
  const trial = ent.periodType === "TRIAL" || ent.identifier === "trial";
  return { status: trial ? "trial" : "pro", expiresAt: ent.expirationDate, willRenew: ent.willRenew };
}

function fromProfile(profile: Profile | null): Pick<EntitlementState, "status" | "expiresAt" | "willRenew"> {
  const status = profile?.plan_status ?? "expired";
  const expiresAt = profile?.plan_expires_at ?? null;
  const live = (status === "trial" || status === "pro") && (!expiresAt || Date.parse(expiresAt) > Date.now());
  return { status: live ? status : "expired", expiresAt, willRenew: profile?.plan_will_renew ?? null };
}

/**
 * A store purchase wins; otherwise a live plan set on the server (public.users) still counts,
 * so a comped test account or a plan granted by the webhook unlocks the app even when
 * RevenueCat on this phone reports nothing.
 */
function applyCustomerInfo(info: CustomerInfo) {
  const fromStore = fromCustomerInfo(info);
  if (fromStore.status === "expired") {
    // Only trust a profile that belongs to the signed-in user (not one left over from an account switch).
    const { user, profile } = useAuthStore.getState();
    const server = fromProfile(profile && profile.id === user?.id ? profile : null);
    if (server.status !== "expired") {
      useEntitlementStore.setState({ ...server, source: "supabase", ready: true });
      return;
    }
  }
  useEntitlementStore.setState({ ...fromStore, source: "revenuecat", ready: true });
}

/** Points RevenueCat at the signed-in Supabase user so webhooks carry our user id. */
async function syncAppUser(userId: string | null) {
  const Purchases = await sdk();
  if (!Purchases) return;
  if (!configured) {
    Purchases.configure({ apiKey: revenueCatKey()!, appUserID: userId ?? undefined });
    Purchases.addCustomerInfoUpdateListener(applyCustomerInfo);
    configured = true;
    currentAppUser = userId;
    return;
  }
  if (userId === currentAppUser) return;
  if (userId) await Purchases.logIn(userId);
  else if (currentAppUser) await Purchases.logOut();
  currentAppUser = userId;
}

/** Re-reads the entitlement from RevenueCat, or from the Supabase profile when RevenueCat can't run. */
export async function refreshEntitlement(): Promise<void> {
  if (!PAYWALL_ENABLED) {
    // Paywall paused: don't touch RevenueCat at all, just report the plan saved on the profile.
    const profile = useAuthStore.getState().profile;
    useEntitlementStore.setState({ ...fromProfile(profile), source: profile ? "supabase" : "none", ready: true });
    return;
  }
  const userId = useAuthStore.getState().user?.id ?? null;
  try {
    const Purchases = await sdk();
    if (Purchases) {
      await syncAppUser(userId);
      applyCustomerInfo(await Purchases.getCustomerInfo());
      return;
    }
  } catch (err) {
    console.warn("[revenuecat] could not read entitlement, falling back to Supabase", err);
  }
  const profile = useAuthStore.getState().profile;
  useEntitlementStore.setState({ ...fromProfile(profile), source: profile ? "supabase" : "none", ready: true });
}

let initialized = false;

/** Call once from the root layout. Follows sign-in changes and keeps the entitlement fresh. */
export async function initEntitlements(): Promise<void> {
  if (initialized) return;
  initialized = true;

  if (__DEV__) {
    const stored = (await AsyncStorage.getItem(DEV_ACCESS_KEY).catch(() => null)) as DevAccess | null;
    const fromEnv = process.env.EXPO_PUBLIC_DEV_ACCESS as DevAccess | undefined;
    const devAccess = stored ?? (fromEnv === "pro" || fromEnv === "none" ? fromEnv : "auto");
    useEntitlementStore.setState({ devAccess });
  }

  let lastUser: string | null | undefined;
  let lastPlan: string | undefined;
  useAuthStore.subscribe((s) => {
    const userId = s.user?.id ?? null;
    const plan = `${s.profile?.plan_status}|${s.profile?.plan_expires_at}`;
    if (!s.initialized) return;
    if (userId === lastUser && plan === lastPlan) return;
    lastUser = userId;
    lastPlan = plan;
    void refreshEntitlement();
  });
  if (useAuthStore.getState().initialized) await refreshEntitlement();
}

// ---------------------------------------------------------------------------
// Purchases
// ---------------------------------------------------------------------------

export type PurchaseResult = { ok: true } | { ok: false; cancelled: boolean; message: string };

async function findPackage(plan: PlanId): Promise<PurchasesPackage | null> {
  const Purchases = await sdk();
  if (!Purchases) return null;
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  const want = PACKAGE_FOR_PLAN[plan];
  return pkgs.find((p) => p.identifier === want.identifier) ?? pkgs.find((p) => String(p.packageType) === want.packageType) ?? null;
}

/** Buys the plan picked on the paywall. The 3-month plan carries the 3-day free trial. */
export async function purchasePlan(plan: PlanId): Promise<PurchaseResult> {
  // Paywall paused: never open the store purchase sheet.
  if (!PAYWALL_ENABLED) return { ok: true };
  if (!isRevenueCatAvailable()) {
    return {
      ok: false,
      cancelled: false,
      message: __DEV__
        ? "Purchases need a development build with EXPO_PUBLIC_REVENUECAT_ANDROID_KEY set. Use the DEV unlock to test the app."
        : "Purchases aren't available on this device.",
    };
  }
  try {
    const Purchases = (await sdk())!;
    await syncAppUser(useAuthStore.getState().user?.id ?? null);
    const pkg = await findPackage(plan);
    if (!pkg) return { ok: false, cancelled: false, message: "This plan isn't available right now. Please try again later." };
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    applyCustomerInfo(customerInfo);
    if (!hasProAccess()) return { ok: false, cancelled: false, message: "Payment went through but Pro isn't active yet. Tap Restore in a moment." };
    return { ok: true };
  } catch (err) {
    const e = err as { userCancelled?: boolean; message?: string };
    if (e?.userCancelled) return { ok: false, cancelled: true, message: "" };
    return { ok: false, cancelled: false, message: e?.message ?? "The purchase didn't go through. Please try again." };
  }
}

export async function restorePurchases(): Promise<PurchaseResult> {
  try {
    const Purchases = await sdk();
    if (!Purchases) {
      await useAuthStore.getState().refreshProfile();
      await refreshEntitlement();
    } else {
      await syncAppUser(useAuthStore.getState().user?.id ?? null);
      applyCustomerInfo(await Purchases.restorePurchases());
    }
    return hasProAccess() ? { ok: true } : { ok: false, cancelled: false, message: "No active BandUp Pro subscription was found for this account." };
  } catch (err) {
    return { ok: false, cancelled: false, message: (err as Error)?.message ?? "Couldn't restore purchases." };
  }
}

// ---------------------------------------------------------------------------
// Dev toggle
// ---------------------------------------------------------------------------

/** __DEV__ only: force the gate open ("pro"), closed ("none"), or use the real entitlement ("auto"). */
export function setDevAccess(value: DevAccess): void {
  if (!__DEV__) return;
  useEntitlementStore.setState({ devAccess: value });
  void AsyncStorage.setItem(DEV_ACCESS_KEY, value).catch(() => {});
}
