/**
 * Rewrites incoming deep links before Expo Router matches them. A Google sign-in redirect can
 * arrive as bandup:///auth/callback?code=…, bandup://auth/callback?code=… or
 * exp://…/--/auth/callback?code=…; every form is sent to the app/auth/callback route
 * (keeping the query and hash) so it never shows "Unmatched Route".
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const idx = path.indexOf("auth/callback");
    if (idx === -1) return path;
    const rest = path.slice(idx + "auth/callback".length);
    return `/auth/callback${rest.startsWith("?") || rest.startsWith("#") ? rest : ""}`;
  } catch {
    return path;
  }
}
