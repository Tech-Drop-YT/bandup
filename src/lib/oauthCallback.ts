import * as Linking from "expo-linking";
import Constants, { ExecutionEnvironment } from "expo-constants";
import type { Session } from "@supabase/supabase-js";
import { requireSupabase } from "@/lib/supabase";

/**
 * Where Supabase sends the browser back after Google sign-in:
 * exp://<ip>:8081/--/auth/callback in Expo Go, bandup://auth/callback in builds.
 * Every form must be listed in Supabase → Authentication → URL Configuration → Redirect URLs.
 */
export function oauthRedirectUri(): string {
  // Same result as expo-auth-session's makeRedirectUri({ path: "auth/callback" }), without
  // pulling in expo-crypto, whose native module intermittently failed to load in Expo Go.
  return Linking.createURL("auth/callback");
}

/**
 * Expo Go only: Supabase refuses a redirect to a bare LAN IP (exp://192.168.0.5:8081/...) even
 * when exp://** is allowed, and silently sends the browser to the Site URL instead, so the
 * Google screen just keeps loading after an account is picked. Returns a readable error with
 * the address that works (the same IP through nip.io), or null when the redirect is fine.
 * `npm start` (scripts/start-expo.mjs) serves Expo on the nip.io address so this never fires.
 */
export function expoGoRedirectProblem(redirect: string = oauthRedirectUri()): string | null {
  if (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) return null;
  const m = /^exp:\/\/(\d{1,3}(?:\.\d{1,3}){3})(:\d+)?/.exec(redirect);
  if (!m) return null;
  const nip = `exp://${m[1].replace(/\./g, "-")}.nip.io${m[2] ?? ""}`;
  return `Google sign-in can't return to ${m[0]} in Expo Go. Close Expo Go, open ${nip} instead (or start Expo with "npm start"), then try again. Email login works on either address.`;
}

export type AuthCallbackParams = {
  code?: string;
  access_token?: string;
  refresh_token?: string;
  error_description?: string;
};

/** Reads the PKCE `code` (query) or implicit-flow tokens (hash) from a callback URL. */
export function parseAuthCallbackUrl(url: string): AuthCallbackParams {
  const out: Record<string, string> = {};
  const { queryParams } = Linking.parse(url);
  for (const [k, v] of Object.entries(queryParams ?? {})) if (typeof v === "string") out[k] = v;
  const hash = url.split("#")[1];
  if (hash) new URLSearchParams(hash).forEach((v, k) => (out[k] = v));
  return {
    code: out.code,
    access_token: out.access_token,
    refresh_token: out.refresh_token,
    error_description: out.error_description ?? out.error,
  };
}

// A PKCE code works once. The in-app browser result and the deep-link route can both see it,
// so the first exchange is shared instead of the second one failing.
const exchanges = new Map<string, Promise<Session | null>>();

/** Turns callback params into a Supabase session (null if the URL carried nothing usable). */
export function completeOAuth(params: AuthCallbackParams): Promise<Session | null> {
  if (params.error_description) return Promise.reject(new Error(params.error_description));
  const key = params.code ?? params.access_token;
  if (!key) return Promise.resolve(null);
  const existing = exchanges.get(key);
  if (existing) return existing;
  const work = (async () => {
    const sb = requireSupabase();
    if (params.code) {
      const { data, error } = await sb.auth.exchangeCodeForSession(params.code);
      if (error) throw error;
      return data.session;
    }
    if (!params.refresh_token) throw new Error("Google sign-in didn't return a refresh token.");
    const { data, error } = await sb.auth.setSession({ access_token: params.access_token!, refresh_token: params.refresh_token });
    if (error) throw error;
    return data.session;
  })();
  // A stalled request gives up after 20 s and is evicted below, so a retry starts fresh.
  const task = Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Google sign-in timed out. Please try again.")), 20000)),
  ]);
  exchanges.set(key, task);
  task.catch(() => exchanges.delete(key));
  return task;
}
