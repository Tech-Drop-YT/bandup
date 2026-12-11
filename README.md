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
- `app/(auth)/login.tsx`, `app/onboarding/index.tsx`: placeholders.

## Student photos
The carousel uses placeholder portraits. To use the real photos from Figma, export the "Photo" layer of each Feature frame at 3x and replace:
- `assets/images/welcome-ai-feedback.png` (Feature 1, round photo)
- `assets/images/welcome-listening.png` (Feature 2, rounded rectangle)
- `assets/images/welcome-visa-band.png` (Feature 3, arch)

Keep the file names and the code picks them up.

## Supabase
Copy `.env.example` to `.env` and fill in your project URL and anon key. The client is created lazily, so the app runs without them.
