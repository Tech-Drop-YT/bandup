-- BandUp 8: Fix-it drills (short Duolingo-style lessons built from the student's own mistakes).
-- Run after the earlier files. Safe to run more than once.
--
-- 1) users.xp_total: lifetime drill XP (only the server writes it).
-- 2) drill_sessions: one row per finished lesson (read-only for the app).
-- 3) drill_ai_usage: rate limit for the `drills` Edge Function (service role only).
-- 4) complete_drill_session(): saves a lesson, adds XP, keeps the streak alive, updates
--    weakness_tracker and reschedules the Mistake Vault cards the lesson practised.

alter table public.users add column if not exists xp_total integer not null default 0;

-- ---------------------------------------------------------------------------
-- drill_sessions
-- ---------------------------------------------------------------------------
create table if not exists public.drill_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.drill_sessions add column if not exists module text not null default 'writing';
alter table public.drill_sessions add column if not exists skill_tag text;
-- 'path' (Home), 'report', 'vault', 'progress'
alter table public.drill_sessions add column if not exists source text not null default 'vault';
alter table public.drill_sessions add column if not exists exercise_count integer not null default 0;
alter table public.drill_sessions add column if not exists correct_first_try integer not null default 0;
alter table public.drill_sessions add column if not exists mistakes integer not null default 0;
alter table public.drill_sessions add column if not exists xp integer not null default 0;
alter table public.drill_sessions add column if not exists perfect boolean not null default false;
alter table public.drill_sessions add column if not exists duration_seconds integer not null default 0;
create index if not exists drill_sessions_user_created_idx on public.drill_sessions (user_id, created_at desc);

alter table public.drill_sessions enable row level security;
drop policy if exists drill_sessions_select_own on public.drill_sessions;
create policy drill_sessions_select_own on public.drill_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.drill_sessions from anon, authenticated;
grant select on public.drill_sessions to authenticated;

-- ---------------------------------------------------------------------------
-- drill_ai_usage (no policies: only the Edge Function's service role reads/writes it)
-- ---------------------------------------------------------------------------
create table if not exists public.drill_ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index if not exists drill_ai_usage_user_kind_idx on public.drill_ai_usage (user_id, kind, created_at desc);
alter table public.drill_ai_usage enable row level security;
revoke all on public.drill_ai_usage from anon, authenticated;

-- ---------------------------------------------------------------------------
-- complete_drill_session()
--   p_vault: [{ "id": "<mistake_vault id>", "quality": 0-5 }] for the cards the lesson used.
--   Returns { xp, xp_total, streak_count }.
-- ---------------------------------------------------------------------------
create or replace function public.complete_drill_session(
  p_module text,
  p_skill_tag text,
  p_source text,
  p_exercises integer,
  p_correct integer,
  p_mistakes integer,
  p_duration integer,
  p_vault jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ex integer := least(greatest(coalesce(p_exercises, 0), 0), 30);
  v_ok integer;
  v_bad integer;
  v_xp integer;
  v_perfect boolean;
  v_tz text;
  v_last date;
  v_day date;
  v_item jsonb;
  v_total integer;
  v_streak integer;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not public.has_active_plan(v_uid) then
    raise exception 'plan_required' using errcode = '42501';
  end if;
  if p_module not in ('listening', 'reading', 'writing', 'speaking') then
    raise exception 'invalid module' using errcode = '22023';
  end if;
  if v_ex = 0 then
    raise exception 'empty lesson' using errcode = '22023';
  end if;
  v_ok := least(greatest(coalesce(p_correct, 0), 0), v_ex);
  v_bad := least(greatest(coalesce(p_mistakes, 0), 0), 60);
  v_perfect := v_bad = 0 and v_ok = v_ex;
  -- 10 XP per first-try answer, +5 per fixed retry, +20 for a perfect lesson. Capped per lesson.
  v_xp := least(v_ok * 10 + greatest(v_ex - v_ok, 0) * 5 + case when v_perfect then 20 else 0 end, 400);

  -- Anti-farming: at most 40 lessons a day count.
  if (select count(*) from public.drill_sessions where user_id = v_uid and created_at > now() - interval '1 day') >= 40 then
    v_xp := 0;
  end if;

  insert into public.drill_sessions (user_id, module, skill_tag, source, exercise_count, correct_first_try, mistakes, xp, perfect, duration_seconds)
  values (v_uid, p_module, left(p_skill_tag, 80), left(coalesce(p_source, 'vault'), 20), v_ex, v_ok, v_bad, v_xp, v_perfect,
          least(greatest(coalesce(p_duration, 0), 0), 7200));

  -- Weakness tracker: every exercise is an attempt; first-try misses are mistakes.
  if p_skill_tag is not null and length(p_skill_tag) > 0 then
    perform public.bump_weakness(v_uid, p_module, left(p_skill_tag, 80), v_ex, v_ex - v_ok);
  end if;

  -- Mistake Vault: reschedule the practised cards (SM-2 in review_vault_item).
  if jsonb_typeof(p_vault) = 'array' then
    for v_item in select * from jsonb_array_elements(p_vault) limit 20 loop
      begin
        perform public.review_vault_item((v_item->>'id')::uuid, least(greatest(coalesce((v_item->>'quality')::integer, 3), 0), 5));
      exception when others then
        null; -- a card that was deleted or isn't theirs is skipped
      end;
    end loop;
  end if;

  -- Streak: a finished lesson counts as today's practice, like a test attempt.
  select timezone, last_active_date into v_tz, v_last from public.users where id = v_uid for update;
  begin
    v_day := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  exception when others then
    v_day := (now() at time zone 'UTC')::date;
  end;
  if v_last is distinct from v_day then
    update public.users
    set streak_count = case when v_last = v_day - 1 then streak_count + 1 else 1 end,
        longest_streak = greatest(longest_streak, case when v_last = v_day - 1 then streak_count + 1 else 1 end),
        last_active_date = v_day
    where id = v_uid;
  end if;

  update public.users set xp_total = xp_total + v_xp where id = v_uid
  returning xp_total, streak_count into v_total, v_streak;

  return jsonb_build_object('xp', v_xp, 'xp_total', v_total, 'streak_count', v_streak);
end;
$$;

revoke all on function public.complete_drill_session(text, text, text, integer, integer, integer, integer, jsonb) from public, anon;
grant execute on function public.complete_drill_session(text, text, text, integer, integer, integer, integer, jsonb) to authenticated;
