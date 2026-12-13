-- BandUp 5: practice flows (Step 6). Run after the first four files. Safe to run more than once.
--
-- 1) add_practice_mistakes(): Listening/Reading answers the student got wrong become
--    Mistake Vault flashcards (Writing/Speaking cards are already added by the Edge Functions).
-- 2) save_mock_exam(): saves the combined Full Mock Band Report as one user_attempts row
--    (module 'mock', mode 'mock_exam'). Writing and Speaking bands are read from the rows the
--    Edge Functions saved, so the AI bands can't be changed by the app.

-- ---------------------------------------------------------------------------
-- 1) Objective mistakes -> mistake_vault
-- ---------------------------------------------------------------------------
create or replace function public.add_practice_mistakes(p_attempt uuid, p_module text, p_items jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_orig text;
  v_fix text;
  v_added integer := 0;
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_module not in ('listening', 'reading') then
    raise exception 'only listening or reading' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 40 then
    raise exception 'invalid items' using errcode = '22023';
  end if;
  if p_attempt is not null and not exists (select 1 from public.user_attempts where id = p_attempt and user_id = v_uid) then
    p_attempt := null;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_orig := left(coalesce(v_item->>'original_text', ''), 400);
    v_fix := left(coalesce(v_item->>'corrected_text', ''), 400);
    continue when v_fix = '';
    insert into public.mistake_vault (user_id, source_attempt_id, module, item_type, original_text, corrected_text, explanation, skill_tag, dedupe_key)
    values (
      v_uid, p_attempt, p_module, 'vocabulary', v_orig, v_fix,
      left(v_item->>'explanation', 600), left(v_item->>'skill_tag', 80),
      md5(p_module || '|' || lower(v_orig) || '|' || lower(v_fix))
    )
    on conflict (user_id, dedupe_key) do update
      set due_date = least(public.mistake_vault.due_date, current_date), is_archived = false;
    get diagnostics v_rows = row_count;
    v_added := v_added + v_rows;
  end loop;
  return v_added;
end;
$$;

revoke all on function public.add_practice_mistakes(uuid, text, jsonb) from public, anon;
grant execute on function public.add_practice_mistakes(uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Full Mock Band Report
-- ---------------------------------------------------------------------------
create or replace function public.save_mock_exam(
  p_listening numeric,
  p_reading numeric,
  p_writing_attempt uuid,
  p_speaking_attempt uuid,
  p_time_spent_seconds integer default 0
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_writing numeric := 0;
  v_speaking numeric := 0;
  v_avg numeric;
  v_overall numeric;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not public.has_active_plan(v_uid) then
    raise exception 'plan required' using errcode = '42501';
  end if;
  if p_listening is null or p_reading is null or p_listening < 0 or p_listening > 9 or p_reading < 0 or p_reading > 9 then
    raise exception 'band out of range' using errcode = '22023';
  end if;

  if p_writing_attempt is not null then
    select overall_band into v_writing from public.user_attempts
      where id = p_writing_attempt and user_id = v_uid and module = 'writing';
  end if;
  if p_speaking_attempt is not null then
    select overall_band into v_speaking from public.user_attempts
      where id = p_speaking_attempt and user_id = v_uid and module = 'speaking';
  end if;
  v_writing := coalesce(v_writing, 0);
  v_speaking := coalesce(v_speaking, 0);

  -- Official IELTS rounding: .25 -> .5, .75 -> next whole band.
  v_avg := (p_listening + p_reading + v_writing + v_speaking) / 4;
  v_overall := case
    when v_avg - floor(v_avg) < 0.25 then floor(v_avg)
    when v_avg - floor(v_avg) < 0.75 then floor(v_avg) + 0.5
    else floor(v_avg) + 1 end;

  insert into public.user_attempts (user_id, module, mode, overall_band, is_valid_attempt, criteria_scores_json, ai_feedback_json, time_spent_seconds)
  values (
    v_uid, 'mock', 'mock_exam', v_overall, v_overall > 0,
    jsonb_build_object('listening', p_listening, 'reading', p_reading, 'writing', v_writing, 'speaking', v_speaking),
    jsonb_build_object('writing_attempt_id', p_writing_attempt, 'speaking_attempt_id', p_speaking_attempt),
    greatest(0, least(6 * 3600, coalesce(p_time_spent_seconds, 0)))
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.save_mock_exam(numeric, numeric, uuid, uuid, integer) from public, anon;
grant execute on function public.save_mock_exam(numeric, numeric, uuid, uuid, integer) to authenticated;
