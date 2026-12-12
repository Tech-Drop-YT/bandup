-- BandUp 2/3: tests_bank, user_attempts, weakness_tracker, daily_roadmap, mistake_vault.
-- Run after 20261212000000_public_users.sql. Safe to run more than once; never drops rows.
-- Existing seeded tests in tests_bank are kept as they are.

-- ===========================================================================
-- tests_bank: the practice library (read-only for the app, Pro/trial only)
-- ===========================================================================
create table if not exists public.tests_bank (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  title text not null,
  created_at timestamptz not null default now()
);

alter table public.tests_bank add column if not exists test_type text not null default 'academic';
alter table public.tests_bank add column if not exists difficulty text not null default 'medium';
-- writing: task1_academic | task1_general | task2. speaking: part1 | part2 | part3.
alter table public.tests_bank add column if not exists task_type text;
alter table public.tests_bank add column if not exists passage_or_prompt text;
alter table public.tests_bank add column if not exists audio_url text;
alter table public.tests_bank add column if not exists image_url text;
alter table public.tests_bank add column if not exists questions_json jsonb not null default '[]'::jsonb;
alter table public.tests_bank add column if not exists answers_json jsonb not null default '[]'::jsonb;
alter table public.tests_bank add column if not exists explanations_json jsonb not null default '[]'::jsonb;
alter table public.tests_bank add column if not exists skill_tags text[] not null default '{}';
alter table public.tests_bank add column if not exists time_limit_seconds integer;
alter table public.tests_bank add column if not exists is_published boolean not null default true;
alter table public.tests_bank add column if not exists sort_order integer not null default 0;

alter table public.tests_bank drop constraint if exists tests_bank_module_check;
alter table public.tests_bank add constraint tests_bank_module_check check (module in ('listening', 'reading', 'writing', 'speaking')) not valid;
alter table public.tests_bank drop constraint if exists tests_bank_test_type_check;
alter table public.tests_bank add constraint tests_bank_test_type_check check (test_type in ('academic', 'general', 'both')) not valid;

create index if not exists tests_bank_module_idx on public.tests_bank (module, test_type, sort_order);

alter table public.tests_bank enable row level security;
drop policy if exists tests_bank_read_active_plan on public.tests_bank;
-- Nothing is free: the library is readable only during the trial or a paid plan.
-- (The Quick Band Check content ships inside the app, so it works before the paywall.)
create policy tests_bank_read_active_plan on public.tests_bank for select to authenticated
  using (is_published and public.has_active_plan((select auth.uid())));
revoke insert, update, delete on public.tests_bank from anon, authenticated;

-- ===========================================================================
-- user_attempts: every scored attempt (Writing/Speaking are written by Edge Functions)
-- ===========================================================================
create table if not exists public.user_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  module text not null,
  overall_band numeric(2, 1) not null default 0,
  created_at timestamptz not null default now()
);

alter table public.user_attempts add column if not exists test_id uuid references public.tests_bank (id) on delete set null;
-- practice | diagnostic | full_exam | mock_exam
alter table public.user_attempts add column if not exists mode text not null default 'practice';
alter table public.user_attempts add column if not exists task_type text;
alter table public.user_attempts add column if not exists user_input_text text;
alter table public.user_attempts add column if not exists user_audio_url text;
alter table public.user_attempts add column if not exists audio_paths text[] not null default '{}';
alter table public.user_attempts add column if not exists transcript text;
alter table public.user_attempts add column if not exists word_count integer;
alter table public.user_attempts add column if not exists is_valid_attempt boolean not null default true;
alter table public.user_attempts add column if not exists criteria_scores_json jsonb not null default '{}'::jsonb;
alter table public.user_attempts add column if not exists ai_feedback_json jsonb not null default '{}'::jsonb;
alter table public.user_attempts add column if not exists top_weakness_tag text;
alter table public.user_attempts add column if not exists time_spent_seconds integer not null default 0;

alter table public.user_attempts drop constraint if exists user_attempts_module_check;
alter table public.user_attempts add constraint user_attempts_module_check check (module in ('listening', 'reading', 'writing', 'speaking', 'mock')) not valid;
alter table public.user_attempts drop constraint if exists user_attempts_mode_check;
alter table public.user_attempts add constraint user_attempts_mode_check check (mode in ('practice', 'diagnostic', 'full_exam', 'mock_exam')) not valid;
alter table public.user_attempts drop constraint if exists user_attempts_band_check;
alter table public.user_attempts add constraint user_attempts_band_check check (overall_band between 0 and 9) not valid;

create index if not exists user_attempts_user_created_idx on public.user_attempts (user_id, created_at desc);
create index if not exists user_attempts_user_module_idx on public.user_attempts (user_id, module, created_at desc);

alter table public.user_attempts enable row level security;
drop policy if exists "Users can access own attempts" on public.user_attempts;
drop policy if exists user_attempts_select_own on public.user_attempts;
drop policy if exists user_attempts_insert_own_objective on public.user_attempts;

create policy user_attempts_select_own on public.user_attempts for select to authenticated
  using ((select auth.uid()) = user_id);
-- The app may save Listening/Reading results it scored itself (answer keys are objective).
-- Diagnostic results can be saved before subscribing; practice needs a live trial or plan.
-- Writing and Speaking rows are inserted only by the Edge Functions, so AI bands can't be faked.
create policy user_attempts_insert_own_objective on public.user_attempts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and module in ('listening', 'reading')
    and (mode = 'diagnostic' or public.has_active_plan((select auth.uid())))
  );
revoke update, delete on public.user_attempts from anon, authenticated;

-- ===========================================================================
-- Streak: bumped by any valid attempt, on the user's local calendar day
-- ===========================================================================
create or replace function public.bump_streak_on_attempt() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
  v_day date;
  v_last date;
begin
  if not new.is_valid_attempt or new.overall_band <= 0 then
    return new;
  end if;

  select timezone, last_active_date into v_tz, v_last from public.users where id = new.user_id for update;
  begin
    v_day := (new.created_at at time zone coalesce(v_tz, 'UTC'))::date;
  exception when others then
    v_day := (new.created_at at time zone 'UTC')::date;
  end;

  if v_last = v_day then
    return new;
  end if;

  update public.users
  set streak_count = case when v_last = v_day - 1 then streak_count + 1 else 1 end,
      longest_streak = greatest(longest_streak, case when v_last = v_day - 1 then streak_count + 1 else 1 end),
      last_active_date = v_day
  where id = new.user_id;
  return new;
end;
$$;

drop trigger if exists user_attempts_bump_streak on public.user_attempts;
create trigger user_attempts_bump_streak after insert on public.user_attempts
  for each row execute function public.bump_streak_on_attempt();
-- Note: streak_count is the streak as of last_active_date. The app should show 0 when
-- last_active_date is older than yesterday in the user's timezone.

-- ===========================================================================
-- weakness_tracker: running error rate per skill tag
-- ===========================================================================
create table if not exists public.weakness_tracker (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  module text not null,
  skill_tag text not null,
  total_attempts integer not null default 0,
  mistake_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.weakness_tracker add column if not exists accuracy_percent numeric(5, 2) generated always as (
  case when total_attempts > 0 then ((total_attempts - mistake_count)::numeric / total_attempts::numeric) * 100 else 100.0 end
) stored;
create unique index if not exists weakness_tracker_user_skill_key on public.weakness_tracker (user_id, skill_tag);

alter table public.weakness_tracker enable row level security;
drop policy if exists "Users can access own weaknesses" on public.weakness_tracker;
drop policy if exists weakness_tracker_select_own on public.weakness_tracker;
create policy weakness_tracker_select_own on public.weakness_tracker for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.weakness_tracker from anon, authenticated;

-- Adds results for one skill tag. The app calls it for its own Listening/Reading results
-- (p_user = itself); Edge Functions call it for Writing/Speaking.
create or replace function public.bump_weakness(
  p_user uuid, p_module text, p_skill_tag text, p_attempts integer, p_mistakes integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' and p_user is distinct from auth.uid() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_attempts < 0 or p_mistakes < 0 or p_mistakes > p_attempts or p_attempts > 200 then
    raise exception 'invalid counts' using errcode = '22023';
  end if;
  insert into public.weakness_tracker (user_id, module, skill_tag, total_attempts, mistake_count, updated_at)
  values (p_user, p_module, p_skill_tag, p_attempts, p_mistakes, now())
  on conflict (user_id, skill_tag) do update
    set total_attempts = public.weakness_tracker.total_attempts + excluded.total_attempts,
        mistake_count = public.weakness_tracker.mistake_count + excluded.mistake_count,
        module = excluded.module,
        updated_at = now();
end;
$$;

revoke all on function public.bump_weakness(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.bump_weakness(uuid, text, text, integer, integer) to authenticated, service_role;

-- ===========================================================================
-- daily_roadmap: today's three tasks
-- ===========================================================================
create table if not exists public.daily_roadmap (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  roadmap_date date not null default current_date,
  created_at timestamptz not null default now()
);

alter table public.daily_roadmap add column if not exists task_1_json jsonb not null default '{}'::jsonb;
alter table public.daily_roadmap add column if not exists task_2_json jsonb not null default '{}'::jsonb;
alter table public.daily_roadmap add column if not exists task_3_json jsonb not null default '{}'::jsonb;
alter table public.daily_roadmap add column if not exists completed_count integer not null default 0;
alter table public.daily_roadmap add column if not exists is_completed boolean not null default false;
create unique index if not exists daily_roadmap_user_date_key on public.daily_roadmap (user_id, roadmap_date);

alter table public.daily_roadmap enable row level security;
drop policy if exists "Users can access own roadmap" on public.daily_roadmap;
drop policy if exists daily_roadmap_select_own on public.daily_roadmap;
drop policy if exists daily_roadmap_insert_own on public.daily_roadmap;
drop policy if exists daily_roadmap_update_own on public.daily_roadmap;
create policy daily_roadmap_select_own on public.daily_roadmap for select to authenticated
  using ((select auth.uid()) = user_id);
create policy daily_roadmap_insert_own on public.daily_roadmap for insert to authenticated
  with check ((select auth.uid()) = user_id and public.has_active_plan((select auth.uid())));
create policy daily_roadmap_update_own on public.daily_roadmap for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke delete on public.daily_roadmap from anon, authenticated;

-- ===========================================================================
-- mistake_vault: grammar/vocab/pronunciation fixes as spaced-repetition flashcards
-- ===========================================================================
create table if not exists public.mistake_vault (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.mistake_vault add column if not exists source_attempt_id uuid references public.user_attempts (id) on delete set null;
alter table public.mistake_vault add column if not exists module text not null default 'writing';
-- grammar | vocabulary | coherence | task_response | pronunciation | fluency
alter table public.mistake_vault add column if not exists item_type text not null default 'grammar';
alter table public.mistake_vault add column if not exists original_text text not null default '';
alter table public.mistake_vault add column if not exists corrected_text text not null default '';
alter table public.mistake_vault add column if not exists explanation text;
alter table public.mistake_vault add column if not exists skill_tag text;
alter table public.mistake_vault add column if not exists dedupe_key text;
-- SM-2 scheduling
alter table public.mistake_vault add column if not exists ease_factor numeric(4, 2) not null default 2.5;
alter table public.mistake_vault add column if not exists interval_days integer not null default 0;
alter table public.mistake_vault add column if not exists repetitions integer not null default 0;
alter table public.mistake_vault add column if not exists lapses integer not null default 0;
alter table public.mistake_vault add column if not exists due_date date not null default current_date;
alter table public.mistake_vault add column if not exists last_reviewed_at timestamptz;
alter table public.mistake_vault add column if not exists is_archived boolean not null default false;

create unique index if not exists mistake_vault_user_dedupe_key on public.mistake_vault (user_id, dedupe_key);
create index if not exists mistake_vault_user_due_idx on public.mistake_vault (user_id, due_date) where not is_archived;

alter table public.mistake_vault enable row level security;
drop policy if exists mistake_vault_select_own on public.mistake_vault;
drop policy if exists mistake_vault_update_own on public.mistake_vault;
drop policy if exists mistake_vault_delete_own on public.mistake_vault;
create policy mistake_vault_select_own on public.mistake_vault for select to authenticated
  using ((select auth.uid()) = user_id);
-- Updates are limited to archiving by column privileges; scheduling goes through review_vault_item().
create policy mistake_vault_update_own on public.mistake_vault for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy mistake_vault_delete_own on public.mistake_vault for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update on public.mistake_vault from anon, authenticated;
grant update (is_archived) on public.mistake_vault to authenticated;

-- Records a flashcard review (quality 0-5, SM-2) and returns the card's next due date.
create or replace function public.review_vault_item(p_id uuid, p_quality integer) returns date
language plpgsql security definer set search_path = '' as $$
declare
  v public.mistake_vault%rowtype;
  v_ease numeric;
  v_interval integer;
  v_reps integer;
  v_lapses integer;
begin
  if p_quality < 0 or p_quality > 5 then
    raise exception 'quality must be 0-5' using errcode = '22023';
  end if;
  select * into v from public.mistake_vault where id = p_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'card not found' using errcode = 'P0002';
  end if;

  v_lapses := v.lapses;
  if p_quality < 3 then
    v_reps := 0;
    v_interval := 1;
    v_lapses := v_lapses + 1;
  else
    v_reps := v.repetitions + 1;
    v_interval := case when v_reps = 1 then 1 when v_reps = 2 then 3 else greatest(1, round(v.interval_days * v.ease_factor)::integer) end;
  end if;
  v_ease := greatest(1.3, v.ease_factor + (0.1 - (5 - p_quality) * (0.08 + (5 - p_quality) * 0.02)));

  update public.mistake_vault
  set repetitions = v_reps, interval_days = v_interval, ease_factor = v_ease, lapses = v_lapses,
      due_date = current_date + v_interval, last_reviewed_at = now()
  where id = p_id;
  return current_date + v_interval;
end;
$$;

revoke all on function public.review_vault_item(uuid, integer) from public, anon;
grant execute on function public.review_vault_item(uuid, integer) to authenticated;
