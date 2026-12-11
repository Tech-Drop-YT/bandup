import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let appStateHooked = false;

/** True when both EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set. */
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
}

/**
 * Lazily creates the Supabase client from EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY (put them in a local .env file, never in git).
 * Sessions persist in AsyncStorage and refresh automatically while the app is
 * in the foreground. Returns null until both env vars are set, so the app
 * still runs without a backend.
 */
export function getSupabase(): SupabaseClient | null {
  if (client) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  // Static web rendering runs in Node, where there is no storage to persist to.
  const canPersist = Platform.OS !== "web" || typeof window !== "undefined";
  client = createClient(url, anonKey, {
    auth: {
      storage: canPersist ? AsyncStorage : undefined,
      persistSession: canPersist,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      // PKCE: the OAuth redirect carries a one-time ?code= that we exchange in-app.
      flowType: "pkce",
    },
  });

  if (!appStateHooked && Platform.OS !== "web") {
    appStateHooked = true;
    // Supabase's recommended React Native setup: only refresh tokens while the app is active.
    AppState.addEventListener("change", (state) => {
      if (state === "active") client?.auth.startAutoRefresh();
      else client?.auth.stopAutoRefresh();
    });
  }
  return client;
}

/** Throws a readable error when the backend isn't configured yet. */
export function requireSupabase(): SupabaseClient {
  const sb = getSupabase();
  if (!sb) {
    throw new Error("Sign-in isn't set up yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env and restart Expo.");
  }
  return sb;
}
