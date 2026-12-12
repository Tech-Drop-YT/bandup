-- BandUp 1/3: public.users (profile, plan status, streak).
-- Safe to run more than once, on a fresh project or on one that already has these
-- tables (from the PRD schema or the earlier draft). It never drops rows.
-- Run in Supabase Dashboard -> SQL Editor, in file order (1, 2, 3).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Table + columns
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.users add column if not exists email text;
alter table public.users add column if not exists full_name text;
alter table public.users add column if not exists avatar_url text;
alter table public.users add column if not exists test_type text;
alter table public.users add column if not exists target_band numeric(2, 1);
alter table public.users add column if not exists exam_date date;
alter table public.users add column if not exists daily_minutes integer;
-- 'trial' | 'pro' | 'expired'. Nothing is free: a user with no live subscription is 'expired'.
alter table public.users add column if not exists plan_status text not null default 'expired';
alter table public.users add column if not exists plan_expires_at timestamptz;
alter table public.users add column if not exists plan_product_id text;
alter table public.users add column if not exists plan_will_renew boolean;
alter table public.users add column if not exists plan_period_started_at timestamptz;
alter table public.users add column if not exists plan_updated_at timestamptz;
-- Full 3-part AI Speaking mocks left in the current billing period.
alter table public.users add column if not exists speaking_credits integer not null default 0;
alter table public.users add column if not exists streak_count integer not null default 0;
alter table public.users add column if not exists longest_streak integer not null default 0;
alter table public.users add column if not exists last_active_date date;
-- IANA zone used to decide which calendar day an attempt counts for (streaks).
alter table public.users add column if not exists timezone text not null default 'Asia/Karachi';
alter table public.users add column if not exists updated_at timestamptz not null default now();

-- English only: drop the PRD's Urdu/Hindi explanation setting if an older build added it.
alter table public.users drop column if exists explanation_lang;

-- Older schemas used 'free' (or nothing). There is no free tier any more.
alter table public.users alter column plan_status set default 'expired';
update public.users set plan_status = 'expired' where plan_status is null or plan_status not in ('trial', 'pro', 'expired');
alter table public.users alter column speaking_credits set default 0;
-- Free-tier credits from the old schema don't carry over: no plan, no credits.
update public.users set speaking_credits = 0 where plan_status = 'expired' and speaking_credits <> 0;
-- The PRD made these NOT NULL with defaults; a profile is created before onboarding answers arrive.
alter table public.users alter column test_type drop not null;
alter table public.users alter column target_band drop not null;
alter table public.users alter column daily_minutes drop not null;
alter table public.users alter column test_type drop default;
alter table public.users alter column target_band drop default;
alter table public.users alter column daily_minutes drop default;

-- Constraints are re-created by name. NOT VALID keeps old rows that don't fit from blocking the run.
alter table public.users drop constraint if exists users_plan_status_check;
alter table public.users add constraint users_plan_status_check check (plan_status in ('trial', 'pro', 'expired')) not valid;
alter table public.users drop constraint if exists users_test_type_check;
alter table public.users add constraint users_test_type_check check (test_type is null or test_type in ('academic', 'general')) not valid;
alter table public.users drop constraint if exists users_target_band_check;
alter table public.users add constraint users_target_band_check check (target_band is null or (target_band between 0 and 9)) not valid;
alter table public.users drop constraint if exists users_daily_minutes_check;
alter table public.users add constraint users_daily_minutes_check check (daily_minutes is null or (daily_minutes between 5 and 240)) not valid;
alter table public.users drop constraint if exists users_speaking_credits_check;
alter table public.users add constraint users_speaking_credits_check check (speaking_credits >= 0) not valid;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;

-- Remove policies from the PRD schema and the earlier draft before re-creating them.
drop policy if exists "Users can access own record" on public.users;
drop policy if exists "Users read own profile" on public.users;
drop policy if exists "Users insert own profile" on public.users;
drop policy if exists "Users update own profile" on public.users;
drop policy if exists users_select_own on public.users;
drop policy if exists users_insert_own on public.users;
drop policy if exists users_update_own on public.users;

create policy users_select_own on public.users for select to authenticated using ((select auth.uid()) = id);
create policy users_insert_own on public.users for insert to authenticated with check ((select auth.uid()) = id);
create policy users_update_own on public.users for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
-- No delete policy: accounts are removed only by the delete-account Edge Function.

-- Column privileges: the app may edit its profile fields, never plan, credits or streak.
-- (id is listed because PostgREST upserts write it back; RLS keeps it pinned to auth.uid().)
-- Those are written only by Edge Functions (service role) and the triggers below.
revoke insert, update, delete on public.users from anon, authenticated;
grant select on public.users to authenticated;
grant insert (id, email, full_name, avatar_url, test_type, target_band, exam_date, daily_minutes, timezone) on public.users to authenticated;
grant update (id, email, full_name, avatar_url, test_type, target_band, exam_date, daily_minutes, timezone) on public.users to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_touch_updated_at on public.users;
create trigger users_touch_updated_at before update on public.users
  for each row execute function public.touch_updated_at();

-- Create the profile row as soon as someone signs up (email or Google).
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

-- Backfill profiles for accounts created before the trigger existed.
insert into public.users (id, email, full_name)
select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Entitlement helper used by RLS and Edge Functions
-- ---------------------------------------------------------------------------
-- True while the user has a live 3-day trial or paid Pro plan.
-- plan_expires_at may be null when the store reports no end date (lifetime / promo).
create or replace function public.has_active_plan(p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.users u
    where u.id = p_user
      -- Signed-in users may only ask about themselves; Edge Functions (service role) about anyone.
      and (p_user = auth.uid() or coalesce(auth.role(), 'service_role') = 'service_role')
      and u.plan_status in ('trial', 'pro')
      and (u.plan_expires_at is null or u.plan_expires_at > now())
  );
$$;

revoke all on function public.has_active_plan(uuid) from public, anon;
grant execute on function public.has_active_plan(uuid) to authenticated, service_role;

-- Takes one full Speaking mock credit. Returns false when none are left.
create or replace function public.consume_speaking_credit(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_rows integer;
begin
  update public.users set speaking_credits = speaking_credits - 1
  where id = p_user and speaking_credits > 0;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

create or replace function public.refund_speaking_credit(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.users set speaking_credits = speaking_credits + 1 where id = p_user;
$$;

revoke all on function public.consume_speaking_credit(uuid) from public, anon, authenticated;
revoke all on function public.refund_speaking_credit(uuid) from public, anon, authenticated;
grant execute on function public.consume_speaking_credit(uuid) to service_role;
grant execute on function public.refund_speaking_credit(uuid) to service_role;
