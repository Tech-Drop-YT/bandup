-- BandUp 7: public bucket for Listening recordings (MP3s made by scripts/generate-listening-audio.mjs).
--   listening-audio/<tests_bank id>.mp3   public read; only the service role (the script) writes.
-- Safe to run more than once.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listening-audio', 'listening-audio', true, 52428800, array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/m4a', 'audio/x-m4a'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- tests_bank.audio_url holds the public URL. (Already added in file 2; repeated so this file stands alone.)
alter table public.tests_bank add column if not exists audio_url text;
