-- BandUp 10: server push reminders (only used by a development / Play Store build).
-- Run after the earlier files. Safe to run more than once.
--
-- The phone schedules Kilo's reminders itself (works in Expo Go). A real build also saves its
-- Expo push token here, plus `local_until`: the time of the last reminder the phone has
-- scheduled. The send-reminders Edge Function only pushes when the phone isn't covering it:
-- after Kilo's goodbye (weekly win-back, stops after 90 days) or if local scheduling failed.
--
-- 1) push_tokens: one row per phone (no client access; written by register_push_token()).
-- 2) register_push_token(): called by the app (src/lib/pushToken.ts).

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.push_tokens add column if not exists platform text;
alter table public.push_tokens add column if not exists timezone text;
alter table public.push_tokens add column if not exists reminder_hour smallint not null default 19;
alter table public.push_tokens add column if not exists reminder_minute smallint not null default 0;
alter table public.push_tokens add column if not exists enabled boolean not null default true;
alter table public.push_tokens add column if not exists local_until timestamptz;
alter table public.push_tokens add column if not exists last_sent_at timestamptz;
alter table public.push_tokens add column if not exists recent_message_ids text[] not null default '{}';
alter table public.push_tokens add column if not exists updated_at timestamptz not null default now();
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

-- No policies: the app goes through register_push_token(), the Edge Function uses the service role.
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.register_push_token(
  p_token text,
  p_platform text,
  p_timezone text,
  p_hour integer,
  p_minute integer,
  p_enabled boolean,
  p_local_until timestamptz
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tz text := null;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then
    raise exception 'not an Expo push token' using errcode = '22023';
  end if;
  if p_timezone is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    v_tz := p_timezone;
  end if;

  -- A phone that changes account moves its token to the new account.
  insert into public.push_tokens as t (token, user_id, platform, timezone, reminder_hour, reminder_minute, enabled, local_until, updated_at)
  values (
    p_token, v_uid, left(p_platform, 16), v_tz,
    least(greatest(coalesce(p_hour, 19), 0), 23), least(greatest(coalesce(p_minute, 0), 0), 59),
    coalesce(p_enabled, true), p_local_until, now()
  )
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        timezone = coalesce(excluded.timezone, t.timezone),
        reminder_hour = excluded.reminder_hour,
        reminder_minute = excluded.reminder_minute,
        enabled = excluded.enabled,
        local_until = excluded.local_until,
        recent_message_ids = case when t.user_id = excluded.user_id then t.recent_message_ids else '{}' end,
        last_sent_at = case when t.user_id = excluded.user_id then t.last_sent_at else null end,
        updated_at = now();
end;
$$;

revoke all on function public.register_push_token(text, text, text, integer, integer, boolean, timestamptz) from public, anon;
grant execute on function public.register_push_token(text, text, text, integer, integer, boolean, timestamptz) to authenticated;
