/**
 * BandUp Pro paywall copy and plans (Figma "Subscription · BandUp Pro" 1:2155).
 * Prices are the Figma copy. Purchases go through RevenueCat (src/lib/revenuecat.ts):
 * "trial" buys the $rc_three_month package (3-day free trial, then PKR 3,500 / 3 months),
 * "monthly" buys $rc_monthly (PKR 1,800 / month).
 */
export type PlanId = "trial" | "monthly";

export type Plan = {
  id: PlanId;
  title: string;
  price: string;
  subtitleLeft: string;
  subtitleRight: string;
  badge?: string;
  cta: string;
};

export const PAYWALL_FEATURES = [
  { icon: "stars", text: "Unlimited AI Essay Grading & Band 8 Rewrites" },
  { icon: "mic", text: "20 Full AI Speaking Mocks + Pronunciation Drills" },
  { icon: "tests", text: "All 50+ Academic & General Mock Tests" },
  { icon: "bolt", text: "Zero Ads & Offline Reading Access" },
] as const;

export const PLANS: Plan[] = [
  {
    id: "trial",
    title: "3-Day Free Trial",
    price: "PKR 1,167/mo",
    subtitleLeft: "Get 3 days free",
    subtitleRight: "Then PKR 3,500 / 3 mos",
    badge: "Free Trial",
    cta: "Start 3-Day Free Trial",
  },
  {
    id: "monthly",
    title: "Monthly Plan",
    price: "PKR 1,800/mo",
    subtitleLeft: "Billed monthly",
    subtitleRight: "Cancel anytime",
    // GUESS: Figma only shows the trial CTA.
    cta: "Subscribe Monthly",
  },
];
