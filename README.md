# BandUp

IELTS preparation app (Expo + Expo Router + TypeScript + NativeWind). See `CLAUDE.md` for the project rules and design tokens.

## Run it
```bash
npm install
npx expo start
```
Scan the QR code with **Expo Go** on Android (or the Camera app on iOS). Press `a` to open an Android emulator.

## What's built (Step 1: App Entry Sequence)
- `app/index.tsx`: splash with Royal Blue gradient, `bandup` wordmark, Kilo on the comet trail, twinkling sparkles; moves to `/welcome` after 2.2 s.
- `app/welcome.tsx`: 3-slide swipeable carousel, animated pill pager, sticky CTAs.
- `app/(auth)/login.tsx`: placeholder.

## Step 2: Onboarding wizard
State lives in `src/store/useOnboardingStore.ts`; every step uses `src/components/onboarding/OnboardingLayout.tsx`.
1. `app/onboarding/index.tsx` (20%): Academic or General Training.
2. `app/onboarding/target-band.tsx` (40%): Band 6.0 to 8.0.
3. `app/onboarding/exam-date.tsx` (60%): date summary card (tap to open the native date picker) and 30/60/90/unbooked presets.
4. `app/onboarding/daily-goal.tsx` (80%): 5-minute stepper (10 to 120) synced with 15/30/45/60+ presets.
5. `app/onboarding/notifications.tsx` (100%): asks for notification permission, then goes to `app/diagnostic/index.tsx` (placeholder for Step 3).

## Step 3: Quick Band Check
- `app/diagnostic/index.tsx` hosts the 4 stages (Listening, Reading, Writing, Speaking) under `DiagnosticHeader`; `Skip` scores the current stage 0.0.
- Content and answer keys: `src/content/diagnostic.ts`. To use a real Listening recording, add it to `assets/audio/` and set `LISTENING.audio = require(...)`; until then a 10-second clip is simulated.
- Scoring rules: `src/lib/scoring.ts` (local, strict, ready to swap for a Supabase Edge Function). Wrong or blank answers score 0.0, Writing under 15 unique words or gibberish scores 0.0, Speaking under 3 seconds scores 0.0, overall uses IELTS rounding.
- All exam text goes through `src/components/ExamTextInput.tsx` (no autocorrect or suggestions).
- `app/diagnostic/scoring.tsx` then `app/diagnostic/result.tsx`, which leads to the paywall.

## Step 4: Login, auth and BandUp Pro paywall
- `src/lib/supabase.ts`: AsyncStorage session persistence, auto refresh while the app is active, PKCE for Google.
- `src/store/useAuthStore.ts`: session, user, profile (`public.users`), isLoading. On sign-in it loads the profile, saves the Google photo to `avatar_url` only when it is empty, and pushes the onboarding answers (`test_type`, `target_band`, `exam_date`, `daily_minutes`) when the Quick Band Check was finished on this device. `signOut()` clears the auth, onboarding and diagnostic stores.
- Screens: `app/(auth)/login.tsx` (Figma 1:2090), `signup.tsx`, `forgot-password.tsx`, `verify-otp.tsx` (the last three are first drafts), `app/auth/callback.tsx` (OAuth deep link), `app/paywall.tsx` (Figma 1:2155), `app/home.tsx` (placeholder with Sign out).
- Draft database schema: `supabase/migrations/20261212000000_public_users.sql` (not applied anywhere yet).

## Student photos
All student photos are placeholder portraits. Export the matching "Photo" layer from Figma at 3x and replace the file with the same name:
- `assets/images/welcome-ai-feedback.png` (Feature 1, round photo)
- `assets/images/welcome-listening.png` (Feature 2, rounded rectangle)
- `assets/images/welcome-visa-band.png` (Feature 3, arch)
- `assets/images/onboarding-academic.png`, `assets/images/onboarding-general.png` (Onboarding 1 cards)
- `assets/images/band-6-0.png`, `band-6-5.png`, `band-7-0.png`, `band-7-5.png`, `band-8-0.png` (Onboarding 2 cards)
- `assets/images/diagnostic-listening-bg.png` (Band Check 1 media card)
- `assets/images/paywall-students.png` (Paywall hero photo)

Keep the file names and the code picks them up.

## Supabase
Copy `.env.example` to `.env` and fill in your project URL and anon key. The client is created lazily, so the app runs without them (sign-in then shows a "not set up" message).

To make sign-in work on your project:
1. Run the draft SQL in `supabase/migrations/` (after reviewing it).
2. Authentication → Providers → Google: turn it on with your Google OAuth client.
3. Authentication → URL Configuration → Redirect URLs: add `bandup://auth/callback` and, for Expo Go, the `exp://…/--/auth/callback` URL that `Linking.createURL("auth/callback")` prints.
4. Authentication → Email Templates: put `{{ .Token }}` in "Confirm signup" and "Reset Password" so emails carry the 6-digit code the app asks for.

## Notifications in Expo Go
The permission prompt works in Expo Go. Push notifications themselves need a development build (`npx expo run:android` or `eas build --profile development`).
