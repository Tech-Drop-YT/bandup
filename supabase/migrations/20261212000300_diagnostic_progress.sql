-- BandUp 4: remember the Quick Band Check per user, so Home resumes at stage 2 after logout/login.
-- Run after the first three files. Safe to run more than once; never drops rows.

alter table public.users add column if not exists diagnostic_scores jsonb;
alter table public.users add column if not exists diagnostic_completed_at timestamptz;

-- Saves a finished Quick Band Check: one 'diagnostic' row per skill in user_attempts
-- (so Progress has the starting bands) and the scores on public.users.
-- SECURITY DEFINER because Writing/Speaking rows can't be inserted by the app directly.
-- The diagnostic is a self-check scored on the phone, so it never consumes credits.
create or replace function public.save_diagnostic(
  p_listening numeric,
  p_reading numeric,
  p_writing numeric,
  p_speaking numeric,
  p_overall numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_band numeric;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  foreach v_band in array array[p_listening, p_reading, p_writing, p_speaking, p_overall] loop
    if v_band is null or v_band < 0 or v_band > 9 then
      raise exception 'band out of range';
    end if;
  end loop;

  insert into public.user_attempts (user_id, module, overall_band, mode, is_valid_attempt)
  values
    (v_uid, 'listening', p_listening, 'diagnostic', p_listening > 0),
    (v_uid, 'reading', p_reading, 'diagnostic', p_reading > 0),
    (v_uid, 'writing', p_writing, 'diagnostic', p_writing > 0),
    (v_uid, 'speaking', p_speaking, 'diagnostic', p_speaking > 0);

  update public.users
     set diagnostic_scores = jsonb_build_object(
           'listening', p_listening, 'reading', p_reading, 'writing', p_writing,
           'speaking', p_speaking, 'overall', p_overall),
         diagnostic_completed_at = now()
   where id = v_uid;
end;
$$;

revoke all on function public.save_diagnostic(numeric, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.save_diagnostic(numeric, numeric, numeric, numeric, numeric) to authenticated;
