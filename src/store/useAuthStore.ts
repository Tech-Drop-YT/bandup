import { create } from "zustand";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import type { Session, Subscription, User } from "@supabase/supabase-js";
import { completeOAuth, oauthRedirectUri, parseAuthCallbackUrl } from "@/lib/oauthCallback";
import { saveDiagnosticWeaknesses } from "@/lib/diagnosticWeakness";
import { forgetSeenAccount, syncSeen } from "@/lib/freshContent";
import { getSupabase, requireSupabase } from "@/lib/supabase";
import { useAppStore } from "@/store/useAppStore";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useOnboardingStore, type TargetBand } from "@/store/useOnboardingStore";

WebBrowser.maybeCompleteAuthSession();

/** A row of public.users. See supabase/migrations/20261212000000_public_users.sql. */
export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  test_type: "academic" | "general" | null;
  target_band: number | null;
  exam_date: string | null;
  daily_minutes: number | null;
  /** Written only by the backend (RevenueCat webhook). Nothing is free: no live plan means "expired". */
  plan_status?: "trial" | "pro" | "expired";
  plan_expires_at?: string | null;
  plan_will_renew?: boolean | null;
  speaking_credits?: number;
  streak_count?: number;
  /** Lifetime Fix-it drill XP (migration 8, written only by complete_drill_session). */
  xp_total?: number;
  /** Quick Band Check result saved by public.save_diagnostic (migration 4). */
  diagnostic_scores?: { listening: number; reading: number; writing: number; speaking: number; overall: number } | null;
  diagnostic_completed_at?: string | null;
  last_active_date?: string | null;
  timezone?: string;
  created_at?: string;
  updated_at?: string;
};

type AuthState = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** True while a sign-in, sign-up or profile load is in flight. */
  isLoading: boolean;
  /** True once the saved session (if any) has been read from storage. */
  initialized: boolean;

  init: () => Promise<void>;
  signInWithGoogle: () => Promise<{ cancelled: boolean }>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<{ needsVerification: boolean }>;
  sendPasswordResetCode: (email: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string, mode: "signup" | "recovery") => Promise<void>;
  resendCode: (email: string, mode: "signup" | "recovery") => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Applies a session obtained outside the store (e.g. the OAuth deep-link route). */
  syncSession: (session: Session | null) => Promise<void>;
  signOut: () => Promise<void>;
  reset: () => void;
};

const initialState = {
  session: null as Session | null,
  user: null as User | null,
  profile: null as Profile | null,
  isLoading: false,
  initialized: false,
};

let authSubscription: Subscription | null = null;
/** Users whose onboarding answers were already pushed this app session. */
const syncedOnboardingFor = new Set<string>();

/** Google puts the photo in avatar_url, and some providers use picture. */
function providerAvatar(user: User): string | null {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const url = meta.avatar_url ?? meta.picture;
  return typeof url === "string" && url.length > 0 ? url : null;
}

function providerName(user: User): string | null {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name = meta.full_name ?? meta.name;
  return typeof name === "string" && name.length > 0 ? name : null;
}

/**
 * True when the student finished onboarding and the Quick Band Check on this
 * device before creating or signing in to their account.
 */
function hasFreshOnboarding(): boolean {
  const d = useDiagnosticStore.getState();
  return d.scores != null && d.ownerId == null;
}

/** Waits until a persisted store has read its saved state from AsyncStorage. */
function waitForStore(store: { persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void } }): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = store.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
    // Never block the launch for long.
    setTimeout(resolve, 3000);
  });
}

/**
 * Copies what the account already has (onboarding answers, Quick Band Check) onto this
 * phone, so a reload, a new build or a new phone never sends a returning student back
 * to onboarding or the Quick Band Check.
 */
function hydrateFromProfile(profile: Profile, userId: string): void {
  const d = useDiagnosticStore.getState();
  const saved = profile.diagnostic_scores;
  if (saved && profile.diagnostic_completed_at && (d.scores == null || d.ownerId === userId || d.ownerId == null)) {
    const fresh = d.scores != null && d.ownerId == null;
    // Keep a newer result taken on this phone that isn't saved yet; otherwise use the account's.
    if (!fresh) d.hydrate({ listening: Number(saved.listening), reading: Number(saved.reading), writing: Number(saved.writing), speaking: Number(saved.speaking), overall: Number(saved.overall) }, userId);
  }
  const o = useOnboardingStore.getState();
  if (profile.test_type === "academic" || profile.test_type === "general") o.setModule(profile.test_type);
  const band = Number(profile.target_band);
  if ([6, 6.5, 7, 7.5, 8].includes(band)) o.setTargetBand(band as TargetBand);
  if (profile.exam_date) o.setExamDate(profile.exam_date);
  if (profile.daily_minutes) o.setDailyMinutes(Number(profile.daily_minutes));
}

/**
 * Loads public.users for the signed-in user, creating the row if the database
 * trigger hasn't, backfills the Google photo, and pushes fresh onboarding answers.
 */
async function loadProfile(user: User): Promise<Profile | null> {
  const sb = getSupabase();
  if (!sb) return null;
  // What this account has already done, so new questions come first (in the background).
  void syncSeen(user.id).catch((e) => console.warn("[fresh] sync failed", e));

  const { data, error } = await sb.from("users").select("*").eq("id", user.id).maybeSingle<Profile>();
  if (error) {
    console.warn("[auth] could not load profile", error.message);
    return null;
  }
  let profile = data;

  if (!profile) {
    const { data: created, error: insertError } = await sb
      .from("users")
      .upsert({ id: user.id, email: user.email ?? null, full_name: providerName(user) }, { onConflict: "id", ignoreDuplicates: true })
      .select("*")
      .maybeSingle<Profile>();
    if (insertError) console.warn("[auth] could not create profile", insertError.message);
    profile = created ?? null;
  }

  // Backfill the Google photo only when no avatar is set, so a custom upload is never overwritten.
  // The filter repeats the check in the database in case another device uploaded one meanwhile.
  const googleAvatar = providerAvatar(user);
  if (googleAvatar && !profile?.avatar_url) {
    const { data: updated, error: avatarError } = await sb
      .from("users")
      .update({ avatar_url: googleAvatar })
      .eq("id", user.id)
      .or("avatar_url.is.null,avatar_url.eq.")
      .select("*")
      .maybeSingle<Profile>();
    if (avatarError) console.warn("[auth] could not save avatar", avatarError.message);
    if (updated) profile = updated;
  }

  await Promise.all([waitForStore(useDiagnosticStore), waitForStore(useOnboardingStore)]);
  if (hasFreshOnboarding()) {
    if (!syncedOnboardingFor.has(user.id)) {
      const o = useOnboardingStore.getState();
      const { data: synced, error: syncError } = await sb
        .from("users")
        .upsert(
          {
            id: user.id,
            email: user.email ?? null,
            test_type: o.module,
            target_band: o.targetBand,
            // GUESS: an unbooked exam is stored as null rather than the 60-day planning date.
            exam_date: o.examPreset === "unbooked" ? null : o.examDate,
            daily_minutes: o.dailyMinutes,
          },
          { onConflict: "id" },
        )
        .select("*")
        .maybeSingle<Profile>();
      if (syncError) console.warn("[auth] could not save onboarding answers", syncError.message);
      else {
        syncedOnboardingFor.add(user.id);
        if (synced) profile = synced;
      }
    }
    // A Quick Band Check taken on this phone (before sign up, or retaken from Home) goes to the account.
    const saved = await saveDiagnostic(user.id);
    if (saved) {
      useDiagnosticStore.getState().setOwner(user.id);
      if (profile) profile = { ...profile, ...saved };
    }
  } else if (profile && !profile.diagnostic_completed_at && useDiagnosticStore.getState().ownerId === user.id) {
    // Saved before migration 4 existed: retry now.
    const saved = await saveDiagnostic(user.id);
    if (saved) profile = { ...profile, ...saved };
  }

  if (profile) hydrateFromProfile(profile, user.id);
  return profile;
}

/**
 * Saves the Quick Band Check taken on this phone to the account, so Home starts at the
 * daily tasks after a logout/login. Uses public.save_diagnostic (all 4 skills); before that
 * migration is run it falls back to the Listening/Reading rows the app may insert itself.
 */
async function saveDiagnostic(userId: string): Promise<Partial<Profile> | null> {
  const sb = getSupabase();
  const scores = useDiagnosticStore.getState().scores;
  if (!sb || !scores) return null;
  const { error } = await sb.rpc("save_diagnostic", {
    p_listening: scores.listening,
    p_reading: scores.reading,
    p_writing: scores.writing,
    p_speaking: scores.speaking,
    p_overall: scores.overall,
  });
  if (!error) {
    await saveDiagnosticWeaknesses(sb, userId);
    return {
      diagnostic_scores: { listening: scores.listening, reading: scores.reading, writing: scores.writing, speaking: scores.speaking, overall: scores.overall },
      diagnostic_completed_at: new Date().toISOString(),
    };
  }
  console.warn("[auth] save_diagnostic failed, saving Listening/Reading only", error.message);
  const { error: insertError } = await sb.from("user_attempts").insert(
    (["listening", "reading"] as const).map((module) => ({
      user_id: userId,
      module,
      overall_band: scores[module],
      mode: "diagnostic",
      is_valid_attempt: scores[module] > 0,
    })),
  );
  if (insertError) console.warn("[auth] could not save the Quick Band Check", insertError.message);
  return null;
}

function friendlyError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid login credentials/i.test(message)) return new Error("That email and password don't match. Try again or reset your password.");
  if (/email not confirmed/i.test(message)) return new Error("Please confirm your email first. We sent you a code.");
  if (/user already registered/i.test(message)) return new Error("An account with this email already exists. Try logging in.");
  if (/token has expired|invalid/i.test(message) && /otp|token/i.test(message)) return new Error("That code is wrong or has expired. Request a new one.");
  if (/network|fetch/i.test(message)) return new Error("Can't reach the server. Check your connection and try again.");
  return error instanceof Error ? error : new Error(message);
}

export const useAuthStore = create<AuthState>((set, get) => {
  async function applySession(session: Session | null) {
    const user = session?.user ?? null;
    set({ session, user });
    useAppStore.getState().setSignedIn(Boolean(user));
    if (!user) {
      set({ profile: null });
      return;
    }
    const profile = await loadProfile(user);
    // Ignore a stale load if the user signed out or switched accounts meanwhile.
    if (get().user?.id === user.id) set({ profile });
  }

  async function run<T>(task: () => Promise<T>): Promise<T> {
    set({ isLoading: true });
    try {
      return await task();
    } catch (error) {
      throw friendlyError(error);
    } finally {
      set({ isLoading: false });
    }
  }

  return {
    ...initialState,

    init: async () => {
      if (get().initialized) return;
      const sb = getSupabase();
      if (!sb) {
        set({ initialized: true });
        return;
      }
      authSubscription?.unsubscribe();
      authSubscription = sb.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") return;
        // Defer: Supabase warns against awaiting other client calls inside this callback.
        setTimeout(() => void applySession(session), 0);
      }).data.subscription;
      const { data } = await sb.auth.getSession();
      await applySession(data.session);
      set({ initialized: true });
    },

    signInWithGoogle: () =>
      run(async () => {
        const sb = requireSupabase();
        // exp://<ip>:8081/--/auth/callback in Expo Go, bandup://auth/callback in builds.
        // Add both to Supabase → Authentication → URL Configuration → Redirect URLs.
        const redirectTo = oauthRedirectUri();

        if (Platform.OS === "web") {
          const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
          if (error) throw error;
          return { cancelled: false };
        }

        const { data, error } = await sb.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
        });
        if (error) throw error;
        if (!data.url) throw new Error("Google sign-in could not start.");

        const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
        if (result.type !== "success" || !result.url) {
          // On some Android devices the browser closes and the deep link opens app/auth/callback
          // instead; that route finishes sign-in, so this isn't treated as an error.
          return { cancelled: true };
        }

        // Exchange the code right here so the user never lands on a route.
        const session = await completeOAuth(parseAuthCallbackUrl(result.url));
        if (!session) throw new Error("Google sign-in didn't return a code.");
        await applySession(session);
        return { cancelled: false };
      }),

    signInWithEmail: (email, password) =>
      run(async () => {
        const sb = requireSupabase();
        const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        await applySession(data.session);
      }),

    signUpWithEmail: (fullName, email, password) =>
      run(async () => {
        const sb = requireSupabase();
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (error) throw error;
        // With "Confirm email" on, Supabase returns no session until the code is verified.
        if (!data.session) return { needsVerification: true };
        await applySession(data.session);
        return { needsVerification: false };
      }),

    sendPasswordResetCode: (email) =>
      run(async () => {
        const sb = requireSupabase();
        const { error } = await sb.auth.resetPasswordForEmail(email.trim());
        if (error) throw error;
      }),

    verifyEmailCode: (email, code, mode) =>
      run(async () => {
        const sb = requireSupabase();
        const { data, error } = await sb.auth.verifyOtp({ email: email.trim(), token: code, type: mode === "signup" ? "signup" : "recovery" });
        if (error) throw error;
        await applySession(data.session);
      }),

    resendCode: (email, mode) =>
      run(async () => {
        const sb = requireSupabase();
        if (mode === "signup") {
          const { error } = await sb.auth.resend({ type: "signup", email: email.trim() });
          if (error) throw error;
        } else {
          const { error } = await sb.auth.resetPasswordForEmail(email.trim());
          if (error) throw error;
        }
      }),

    updatePassword: (password) =>
      run(async () => {
        const sb = requireSupabase();
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
      }),

    refreshProfile: async () => {
      const user = get().user;
      if (!user) return;
      const profile = await loadProfile(user);
      if (get().user?.id === user.id) set({ profile });
    },

    syncSession: (session) => applySession(session),

    signOut: async () => {
      forgetSeenAccount();
      set({ isLoading: true });
      try {
        await getSupabase()?.auth.signOut();
      } catch (error) {
        // Still clear local state so a fresh account can be tested.
        console.warn("[auth] sign out failed", error);
      } finally {
        syncedOnboardingFor.clear();
        get().reset();
        useOnboardingStore.getState().reset();
        useDiagnosticStore.getState().reset();
        useAppStore.getState().setSignedIn(false);
      }
    },

    // Keeps the auth listener and `initialized` so the app keeps tracking sign-ins.
    reset: () => set({ session: null, user: null, profile: null, isLoading: false }),
  };
});
