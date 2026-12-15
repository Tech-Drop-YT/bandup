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
8. `migrations/20261213000300_fix_it_drills.sql` (Fix-it drills: `users.xp_total`, `drill_sessions`, `complete_drill_session()` for XP, streak, weak spots and Vault dates)

### Human-voice Listening audio (Microsoft Azure Speech)

The `listening-audio` Edge Function voices every Listening script with Azure neural voices
(HD "Dragon" voices first where your region offers them, then the Multilingual voices) and
stores the MP3s in the `listening-audio` bucket. The app downloads them once and plays them from
the phone. Each file name carries a hash of its script, so a recording only plays with the
questions it was made for. Until a recording exists, the app uses the bundled Kokoro one.

1. Run `migrations/20261215000000_listening_audio_manifest.sql` in the SQL Editor (lets the bucket hold the manifest).
2. Secrets (Dashboard > Edge Functions > Secrets, or CLI):
   ```bash
   npx supabase secrets set AZURE_SPEECH_KEY=<KEY 1 from Azure> AZURE_SPEECH_REGION=<e.g. eastus> \
     LISTENING_ADMIN_TOKEN=<any long password you make up>
   ```
3. Deploy: `npx supabase functions deploy listening-audio --no-verify-jwt`
4. Make the recordings (about 4,000 characters of the free 500,000 a month):
   ```bash
   curl -X POST https://<ref>.supabase.co/functions/v1/listening-audio \
     -H "Authorization: Bearer <LISTENING_ADMIN_TOKEN>" -H "Content-Type: application/json" \
     -d '{"mode":"all"}'
   ```
   `{"mode":"missing"}` only voices new or changed scripts (run it after adding Listening rows),
   `{"mode":"id","id":"<tests_bank id>"}` one test, `{"mode":"voices"}` lists your region's English voices.
   The reply lists each file and the voices used; "notes" shows any voice that fell back.

Voices per test live in `src/content/listening/scripts.json` (`azure`); copy that file to
`supabase/functions/listening-audio/scripts.json` after editing and run
`npx tsx scripts/listening-audio/verify.ts`.

### Offline fallback voice (Kokoro, free and open source)

Listening recordings are made with [Kokoro](https://github.com/thewh1teagle/kokoro-onnx), an open-source
neural voice model (Apache-2.0). It runs on a laptop CPU, costs nothing and needs no API key.

- **Tests that ship with the app** (Quick Band Check, the two sample tests, "University Library
  Orientation Tour") already have MP3s in `assets/audio/listening/`, made from
  `src/content/listening/scripts.json`. The app reads the same file, so the recording and the
  questions can't drift apart. Nothing to upload.
- **New Listening rows in `tests_bank`**: put the full tapescript in `passage_or_prompt` ("Name:" at
  the start of a line for each speaker in a dialogue), then on your computer:

```bash
python3 -m venv .venv-tts && .venv-tts/bin/pip install kokoro-onnx soundfile   # once; needs ffmpeg (brew install ffmpeg)
mkdir -p ~/.cache/kokoro && (cd ~/.cache/kokoro && \
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx && \
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin)
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service role key> \
  .venv-tts/bin/python scripts/listening-audio/generate.py supabase --missing --dry-run   # see what it would make
# then without --dry-run; or --id <tests_bank id> for one test
```

It uploads `listening-audio/<id>.mp3` and sets `tests_bank.audio_url`. The app streams it (Play starts
in a second or two) and only uses the phone's own voice when a test has no recording at all.
After editing `scripts.json`, run `generate.py bundle` and `npx tsx scripts/listening-audio/verify.ts`.

All five are idempotent: safe to re-run, they keep existing rows and seeded tests, and they
upgrade tables created from the PRD schema (drops only `users.explanation_lang`).

Plan columns (`plan_status`, `plan_expires_at`, `speaking_credits`, `streak_count`) can't be
written by the app. To give a test account Pro by hand:

```sql
update public.users set plan_status = 'pro', plan_expires_at = now() + interval '30 days', speaking_credits = 20
where email = 'you@example.com';
```

### Kilo's study reminders (phone notifications)

**Nothing to run for Expo Go.** The phone schedules Kilo's reminders itself
(`src/lib/reminders.ts`), so they arrive even when BandUp is closed: a daily nudge at the
student's reminder time (Profile > Reminders, default 7:00 PM), a 9:30 PM streak saver when
that time is before 9 PM (later times already land close to it),
then comeback messages on days 2, 3, 5, 7, 10 and 14 if they stay away, and a goodbye on
day 21. Opening the app re-plans the whole chain. The copy is
`functions/_shared/reminderMessages.json` (shared with the server); check it with
`npx tsx scripts/reminders/preview.ts`.

**Server push (only in a development or Play Store build).** Expo Go on Android can't receive
remote push. In a real build the app also saves its Expo push token, and `send-reminders`
sends a weekly win-back after the phone's goodbye (up to 90 days), or the daily chain if the
phone never managed to schedule. To turn it on:

1. `npx eas init` once (adds `extra.eas.projectId` to app.json), and add your Firebase
   `google-services.json` + FCM key in EAS (https://docs.expo.dev/push-notifications/fcm-credentials/).
2. Run `migrations/20261215000100_push_reminders.sql` in the SQL Editor.
3. `npx supabase secrets set REMINDERS_CRON_TOKEN=<any long password you make up>`
   (optional `EXPO_ACCESS_TOKEN` if you turn on push security in Expo).
4. `npx supabase functions deploy send-reminders --no-verify-jwt`
5. Try it without sending anything:
   ```bash
   curl -X POST https://<ref>.supabase.co/functions/v1/send-reminders \
     -H "Authorization: Bearer <REMINDERS_CRON_TOKEN>" -H "Content-Type: application/json" -d '{"dryRun":true}'
   ```
6. Run it every 30 minutes (SQL Editor; Database > Extensions: enable `pg_cron` and `pg_net` first):
   ```sql
   select cron.schedule('send-reminders', '*/30 * * * *', $$
     select net.http_post(
       url := 'https://<ref>.supabase.co/functions/v1/send-reminders',
       headers := jsonb_build_object('Authorization', 'Bearer <REMINDERS_CRON_TOKEN>', 'Content-Type', 'application/json'),
       body := '{}'::jsonb
     );
   $$);
   ```

## 2. Edge Function secrets

Dashboard -> Edge Functions -> Secrets (or `npx supabase secrets set NAME=value`):

| Secret | Needed by | Value |
| --- | --- | --- |
| `GEMINI_API_KEY` | evaluate-writing, evaluate-speaking, drills | Google AI Studio API key |
| `GEMINI_MODEL` | optional | Defaults to `gemini-flash-latest` (sent with low thinking, so it answers in seconds) |
| `GEMINI_FALLBACK_MODELS` | optional | Comma-separated models tried when the first is busy, slow or missing. Defaults to `gemini-flash-lite-latest` (Gemini 2.5 Flash is no longer available) |
| `REVENUECAT_SECRET_API_KEY` | revenuecat-webhook, entitlement checks, delete-account | RevenueCat -> API keys -> Secret key (`sk_...`) |
| `REVENUECAT_WEBHOOK_AUTH` | revenuecat-webhook | Any long random string; paste the same value in RevenueCat's webhook Authorization header |
| `REVENUECAT_ENTITLEMENT_ID` | optional | Defaults to `pro` |
| `REMINDERS_CRON_TOKEN` | send-reminders | Any long random string; the cron job sends it |
| `EXPO_ACCESS_TOKEN` | optional, send-reminders | Only if Expo push security is turned on |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically.

## 3. Deploy (from ~/bandup on your Mac)

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase functions deploy evaluate-writing
npx supabase functions deploy evaluate-speaking
npx supabase functions deploy delete-account
npx supabase functions deploy drills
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
| `drills` | Fix-it drills: `generate` writes fresh practice sentences on the same rule as the student's mistakes; `check_speech` transcribes a Say-it recording and scores the words. Rate limited (30 lessons, 150 speech checks a day) |
| `delete-account` | Verifies the JWT, removes storage files and rows, deletes the auth user. Body: `{ "confirm": "DELETE" }` |
| `send-reminders` | Server push for Kilo's reminders in real builds, only when the phone's own schedule has run out. Body `{ "dryRun": true }` previews |
| `revenuecat-webhook` | Mirrors the RevenueCat entitlement into `users.plan_status` and refills Speaking credits |
