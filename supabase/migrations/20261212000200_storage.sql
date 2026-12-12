-- BandUp 3/3: Storage buckets and policies. Run after files 1 and 2. Safe to run more than once.
-- Every object lives under a folder named after its owner: <user id>/<file>.
--   avatars/<uid>/avatar.jpg                         public read, owner write
--   speaking-recordings/<uid>/<session>/<part>.m4a   private, owner read/write

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'speaking-recordings', 'speaking-recordings', false, 26214400,
  array['audio/m4a', 'audio/x-m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/ogg', 'audio/3gpp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Drop policies by name so re-running replaces them (includes names older builds used).
drop policy if exists bandup_avatars_public_read on storage.objects;
drop policy if exists bandup_avatars_insert_own on storage.objects;
drop policy if exists bandup_avatars_update_own on storage.objects;
drop policy if exists bandup_avatars_delete_own on storage.objects;
drop policy if exists bandup_recordings_select_own on storage.objects;
drop policy if exists bandup_recordings_insert_own on storage.objects;
drop policy if exists bandup_recordings_update_own on storage.objects;
drop policy if exists bandup_recordings_delete_own on storage.objects;

-- avatars: anyone can read; a signed-in user writes only inside their own folder.
create policy bandup_avatars_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatars');
create policy bandup_avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy bandup_avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy bandup_avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- speaking-recordings: private; only the owner can read, write or delete their files.
create policy bandup_recordings_select_own on storage.objects for select to authenticated
  using (bucket_id = 'speaking-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy bandup_recordings_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'speaking-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy bandup_recordings_update_own on storage.objects for update to authenticated
  using (bucket_id = 'speaking-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'speaking-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy bandup_recordings_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'speaking-recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
