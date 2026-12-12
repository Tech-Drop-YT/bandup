import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";
import { HttpError, requireEnv } from "./http.ts";

let admin: SupabaseClient | null = null;

/** Service-role client. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by Supabase automatically. */
export function adminClient(): SupabaseClient {
  if (!admin) {
    admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

/** Verifies the caller's Supabase JWT (Authorization: Bearer <access token>) and returns the user. */
export async function requireUser(req: Request): Promise<User> {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new HttpError(401, "unauthorized", "Please sign in again.");
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "unauthorized", "Your session has expired. Please sign in again.");
  return data.user;
}

export function isAnonymous(user: User): boolean {
  return Boolean((user as User & { is_anonymous?: boolean }).is_anonymous);
}
