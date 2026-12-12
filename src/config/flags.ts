/**
 * App-wide feature flags.
 *
 * PAYWALL_ENABLED: the BandUp Pro paywall (3-day free trial, then Pro) and RevenueCat purchases.
 * Paused (false) so the whole app can be tested freely: every tab opens, the paywall screen
 * redirects away and no purchase sheet or alert appears. The billing code (app/paywall.tsx,
 * src/lib/revenuecat.ts, the revenuecat-webhook function) is kept intact.
 * Switch back to true when Google Play Billing is ready. The paywall then shows right after
 * sign-up (after the reminders screen) for anyone without an active trial or Pro plan.
 */
export const PAYWALL_ENABLED: boolean = false;
