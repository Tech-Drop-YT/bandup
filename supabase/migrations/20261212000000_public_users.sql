-- DRAFT, not applied anywhere. Review before running on your Supabase project
-- (SQL editor, or `supabase db push` with the Supabase CLI).
-- public.users holds the profile the app reads in src/store/useAuthStore.ts.

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  test_type text check (test_type in ('academic', 'general')),
  target_band numeric(2, 1) check (target_band between 0 and 9),
  exam_date date,
  daily_minutes smallint check (daily_minutes between 10 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.users enable row level security;

create policy "Users read own profile" on public.users
  for select using (auth.uid() = id);
create policy "Users insert own profile" on public.users
  for insert with check (auth.uid() = id);
create policy "Users update own profile" on public.users
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Keep updated_at fresh.
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_touch_updated_at on public.users;
create trigger users_touch_updated_at before update on public.users
  for each row execute function public.touch_updated_at();

-- Create the profile row as soon as someone signs up (email or Google).
-- avatar_url is left empty here; the app backfills the Google photo only when it is empty.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
