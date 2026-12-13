# BandUp backend (Supabase)

Nothing here touches your live project by itself. You run the SQL and deploy the functions.

## 1. Database (SQL Editor)

Supabase Dashboard -> SQL Editor -> New query. Paste and run each file, in this order:

1. `migrations/20261212000000_public_users.sql` (profile, plan status, streak, entitlement helpers)
2. `migrations/20261212000100_learning_tables.sql` (tests_bank, user_attempts, weakness_tracker, daily_roadmap, mistake_vault)
3. `migrations/20261212000200_storage.sql` (avatars + speaking-recordings buckets and policies)
4. `migrations/20261212000300_diagnostic_progress.sql` (saves the Quick Band Check per user so Home resumes after login)
5. `migrations/20261213000000_practice_and_mock.sql` (Listening/Reading mistakes into the Mistake Vault, Full Mock Band Report)
6. `migrations/20261213000100_vault_legacy_fix.sql` (lets Mistake Vault saves work on a table left over from the older app)
7. `migrations/20261213000200_listening_audio.sql` (public `listening-audio` bucket for Listening MP3s)

### Human-voice Listening audio (ElevenLabs)

Run on your computer from the project folder (Node 18+). The keys stay on your computer and are never added to the app.

```bash
SUPABASE_URL=https://<ref>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service role key> \
ELEVENLABS_API_KEY=<elevenlabs key> \
node scripts/generate-listening-audio.mjs --missing --dry-run   # see what it would make
# then without --dry-run; or --id <tests_bank id> for one test
```

It reads each Listening test's script (content_json.transcript/script/..., else passage_or_prompt), voices "Name:" lines with two voices (ELEVENLABS_VOICE_A / ELEVENLABS_VOICE_B), uploads `listening-audio/<id>.mp3` and sets `tests_bank.audio_url`. The app preloads that MP3 and only uses the phone's AI voice when a test has none.

All five are idempotent: safe to re-run, they keep existing rows and seeded tests, and they
upgrade tables created from the PRD schema (drops only `users.explanation_lang`).

Plan columns (`plan_status`, `plan_expires_at`, `speaking_credits`, `streak_count`) can't be
written by the app. To give a test account Pro by hand:

```sql
update public.users set plan_status = 'pro', plan_expires_at = now() + interval '30 days', speaking_credits = 20
where email = 'you@example.com';
```

## 2. Edge Function secrets

Dashboard -> Edge Functions -> Secrets (or `npx supabase secrets set NAME=value`):

| Secret | Needed by | Value |
| --- | --- | --- |
| `GEMINI_API_KEY` | evaluate-writing, evaluate-speaking | Google AI Studio API key |
| `GEMINI_MODEL` | optional | Defaults to `gemini-flash-latest` |
| `REVENUECAT_SECRET_API_KEY` | revenuecat-webhook, entitlement checks, delete-account | RevenueCat -> API keys -> Secret key (`sk_...`) |
| `REVENUECAT_WEBHOOK_AUTH` | revenuecat-webhook | Any long random string; paste the same value in RevenueCat's webhook Authorization header |
| `REVENUECAT_ENTITLEMENT_ID` | optional | Defaults to `pro` |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically.

## 3. Deploy (from ~/bandup on your Mac)

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase functions deploy evaluate-writing
npx supabase functions deploy evaluate-speaking
npx supabase functions deploy delete-account
npx supabase functions deploy revenuecat-webhook --no-verify-jwt
```

If the CLI asks for Docker, add `--use-api` to each deploy command.

## 4. RevenueCat + Google Play

- Entitlement: `pro`.
- Current offering with two packages: `$rc_three_month` (3-month base plan with a 3-day free-trial
  offer, PKR 3,500) and `$rc_monthly` (PKR 1,800).
- Webhook URL: `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`,
  Authorization header = `REVENUECAT_WEBHOOK_AUTH`.
- App: put the public Android SDK key in `.env` as `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
  Purchases need an EAS development build; Expo Go uses the `__DEV__` unlock instead.

## Functions

| Function | Does |
| --- | --- |
| `evaluate-writing` | Anti-gaming pre-check (0.0 without an AI call), 4 criteria from Gemini, official 0.5 rounding, inline Band 8 rewrites, vault items |
| `evaluate-speaking` | Diagnostic, single-question practice and full 3-part test; Part 3 follow-ups; silent or under-5-word answers score 0.0 |
| `delete-account` | Verifies the JWT, removes storage files and rows, deletes the auth user. Body: `{ "confirm": "DELETE" }` |
| `revenuecat-webhook` | Mirrors the RevenueCat entitlement into `users.plan_status` and refills Speaking credits |
