/**
 * App-wide feature flags.
 *
 * PAYWALL_ENABLED: the BandUp Pro paywall (3-day free trial, then Pro) and RevenueCat purchases.
 * On (true, since 2026-12-16): the paywall shows right after sign-up (after the reminders
 * screen) for anyone without an active trial or Pro plan, and ProGate locks the main tabs.
 * A plan set on the server (public.users.plan_status, e.g. a comped test account) unlocks the
 * app even when RevenueCat reports no purchase.
 * Set it to false to pause: every tab opens, the paywall screen redirects away and no
 * purchase sheet appears. The billing code stays intact either way.
 */
export const PAYWALL_ENABLED: boolean = true;
