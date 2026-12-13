import { BackendError } from "@/lib/backend";

/** Plain-English message for a failed scoring call. */
export function scoringErrorMessage(e: unknown): string {
  if (e instanceof BackendError) {
    if (e.code === "plan_required") return "AI scoring needs an active 3-day trial or BandUp Pro on this account.";
    if (e.code === "no_speaking_credits") return "You have no Speaking credits left for this period.";
    if (e.code === "network") return "Can't reach the server. Check your connection and try again.";
    return e.message;
  }
  if (e instanceof Error && /EXPO_PUBLIC_SUPABASE/.test(e.message)) return "Sign in to have this scored by the AI examiner.";
  return "Scoring failed. Please try again.";
}
