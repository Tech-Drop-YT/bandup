-- BandUp 6: make mistake_vault accept inserts on projects whose table came from the older app.
-- The old table had NOT NULL columns with no default (category, explanation, improved_text,
-- source_module, ...), a CHECK that only allowed writing/speaking, and UNIQUE (user_id, original_text).
-- Safe to run more than once, and a no-op on a fresh database.

do $$
declare
  col record;
  con record;
begin
  if to_regclass('public.mistake_vault') is null then
    return;
  end if;

  -- 1. Any NOT NULL column without a default, other than id/user_id, becomes nullable.
  for col in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'mistake_vault'
      and is_nullable = 'NO'
      and column_default is null
      and column_name not in ('id', 'user_id')
  loop
    execute format('alter table public.mistake_vault alter column %I drop not null', col.column_name);
    raise notice 'mistake_vault.% is now nullable', col.column_name;
  end loop;

  -- 2. Drop the old CHECK on source_module, whatever its exact name.
  for con in
    select conname
    from pg_constraint
    where conrelid = 'public.mistake_vault'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%source_module%'
  loop
    execute format('alter table public.mistake_vault drop constraint %I', con.conname);
    raise notice 'dropped check %', con.conname;
  end loop;

  -- 3. Drop the old UNIQUE (user_id, original_text). BandUp de-duplicates on (user_id, dedupe_key).
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.mistake_vault'::regclass
      and conname = 'mistake_vault_user_original_unique'
  ) then
    alter table public.mistake_vault drop constraint mistake_vault_user_original_unique;
    raise notice 'dropped mistake_vault_user_original_unique';
  end if;
end $$;

drop index if exists public.mistake_vault_user_original_unique;

-- 4. Policies: drop anything left from the older app, then set BandUp's own-row rules.
--    Users may read, insert, update and delete only their own cards.
--    SM-2 scheduling columns stay server-side (review_vault_item), so a client can't fake progress.
do $$
declare
  pol record;
begin
  if to_regclass('public.mistake_vault') is null then
    return;
  end if;

  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'mistake_vault'
  loop
    execute format('drop policy %I on public.mistake_vault', pol.policyname);
  end loop;

  alter table public.mistake_vault enable row level security;

  create policy mistake_vault_select_own on public.mistake_vault for select to authenticated
    using ((select auth.uid()) = user_id);
  create policy mistake_vault_insert_own on public.mistake_vault for insert to authenticated
    with check ((select auth.uid()) = user_id);
  create policy mistake_vault_update_own on public.mistake_vault for update to authenticated
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  create policy mistake_vault_delete_own on public.mistake_vault for delete to authenticated
    using ((select auth.uid()) = user_id);

  revoke insert, update on public.mistake_vault from anon, authenticated;
  grant select, delete on public.mistake_vault to authenticated;
  grant insert (user_id, module, item_type, original_text, corrected_text, explanation, skill_tag, dedupe_key, source_attempt_id)
    on public.mistake_vault to authenticated;
  grant update (is_archived, corrected_text, explanation) on public.mistake_vault to authenticated;
end $$;
