# BandUp: permanent project rules

BandUp is an IELTS preparation app for Android (React Native + Expo). Follow these rules in every session.

## Stack
- Expo (TypeScript, strict) with **Expo Router**. Routes live in `app/` at the project root; non-route code lives in `src/`.
- **NativeWind v4** (Tailwind 3.4) for styling. Theme values come from `src/theme/tokens.json`, shared by `tailwind.config.js` and `src/theme/tokens.ts`.
- **Zustand** for app state (`src/store/`).
- **Supabase** via `@supabase/supabase-js` (`src/lib/supabase.ts`, configured from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`).
- Add packages with `npx expo install <pkg>` so versions match the Expo SDK. Stick to modules that run in Expo Go unless a dev build is agreed.
- Import from `src/` with the `@/` alias, for example `import { colors } from "@/theme/tokens"`.

## Design system (light-first)
- Never hardcode a colour, radius or font that exists as a token. Use `src/theme/tokens.ts` or the matching NativeWind class.
- Primary Blue: `#2F6BFF` (matches Figma; gradient `#2F6BFF` to `#1D4ED8` / `#1E3A8A`; button shadow `#1A47CC`)
- Primary Dark Text: `#0F172A`
- Secondary Muted Text: `#64748B`
- Screen Background: `#F8FAFC` / `#FFFFFF`
- Card Border: `#E2E8F0`; Selected Border: `#0F172A` at 1.5px
- Radius: `24px` for cards, `999px` (full pill) for primary CTA buttons
- Accent yellow `#FACC15` (wordmark "up", sparkles)
- Fonts: Fredoka (wordmark, numbers), Nunito Bold (headings), Inter (body, buttons)
- Primary CTAs use `src/components/Button.tsx` (`variant="primary" | "secondary"`).

## Mascot
- "Kilo": a flat 2D dark charcoal cat with a bright Royal Blue (`#2F6BFF`) headband and expressive white eyes.
- Mascot assets live in `assets/mascot/`. The vector component is `src/components/mascot/KiloHead.tsx`.
- If a new pose has no image file yet, add a clean SVG/PNG placeholder so the app always compiles.

## Design source
- Figma: https://www.figma.com/design/tIBfLguEhXxGFbm2XTkArG/Untitled?node-id=1-154 (section "App Flow": Splash, Feature 1-3, Onboarding, Login, Home, Practice, Progress).
- Primary blue matches Figma exactly (`#2F6BFF`). Other neutrals follow the tokens above, not Figma.

## Checks
- Always run `npx tsc --noEmit` after edits and leave zero TypeScript errors.

## Monetization flow
- Nothing is free: a 3-day free trial, then BandUp Pro (RevenueCat + Google Play).
- Flow order: Onboarding -> Quick Band Check -> result ("Build my Band X plan") -> Sign up / Log in -> Reminders (notifications) -> **BandUp Pro paywall** -> main tabs. The paywall belongs **after signup**, never before it. The routing lives in `src/lib/afterAuth.ts` (`goAfterAuth`, `goAfterRemindersStep`); `ProGate` in `app/(tabs)/_layout.tsx` is the backstop.
- **On** (since 2026-12-16): `PAYWALL_ENABLED = true` in `src/config/flags.ts`. Set it to `false` to pause (every tab opens, `/paywall` redirects away, no purchase sheet). Keep `app/paywall.tsx`, `src/lib/revenuecat.ts` and `supabase/functions/revenuecat-webhook` intact.
- A live plan on the server (`public.users.plan_status`) unlocks the app even when RevenueCat reports no purchase. Test accounts stay Pro with `plan_comp = true` (migration `20261216000000_comp_pro_accounts.sql`); never hardcode an email in the app.
- Google sign-in in Expo Go needs the nip.io address (`npm start` serves it); Supabase Redirect URLs must list `exp://**` and `bandup://**`.
