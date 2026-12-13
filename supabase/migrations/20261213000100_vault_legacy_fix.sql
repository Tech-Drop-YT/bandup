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
