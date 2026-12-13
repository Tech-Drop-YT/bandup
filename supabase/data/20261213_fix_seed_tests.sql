-- BandUp data fix for the seed rows that came from the older app. Safe to run more than once.
-- Run in the Supabase SQL Editor.

-- 1) Listening "University Library Orientation Tour": add the full script (it only had a one-line intro),
--    remove the placeholder audio URL, and accept "three" as well as "3" for question 2.
update public.tests_bank
set passage_or_prompt = $script$Good morning, everyone, and welcome to the university library. I'm Helen Marsh, the head librarian, and I'd like to explain the new study room booking rules before your first week of classes.
First, our opening hours. Last year the library stayed open until midnight on Tuesdays, but that has changed. For the new semester, late-night opening has moved to Thursday, so every Thursday you can study here until midnight. On Saturdays we close at six in the evening.
Now, booking a space. You can reserve study spaces through the library app up to one week in advance. The group study tables on the ground floor are very popular during exam season, so you can book them for a maximum of two hours per day. The private study pods on the upper floor are designed for quiet individual work, and there the limit is longer: you can book a pod for up to three hours per day.
If you don't arrive within fifteen minutes of your booking, the space is released to other students. Finally, food is not allowed in the pods, although drinks with a lid are fine. Enjoy your studies, and do ask at the help desk if you have any questions.$script$,
    audio_url = null,
    answers_json = '[{"id": 1, "answer": "B"}, {"id": 2, "answer": ["3", "three"]}]'::jsonb,
    time_limit_seconds = coalesce(time_limit_seconds, 300)
where id = '6209d6f7-f8e6-4a7a-b5ff-a41a76c7c7d3';

-- 2) Writing rows have no task_type, so word limits and scoring treated every one as Task 2.
update public.tests_bank set task_type = 'task1_academic'
where id in ('11111111-1111-4111-8111-000000000201', '11111111-1111-4111-8111-000000000202', '11111111-1111-4111-8111-000000000203',
             '11111111-1111-4111-8111-000000000204', '11111111-1111-4111-8111-000000000205');
update public.tests_bank set task_type = 'task1_general'
where id in ('11111111-1111-4111-8111-000000000206', '11111111-1111-4111-8111-000000000207', '11111111-1111-4111-8111-000000000208',
             '11111111-1111-4111-8111-000000000209');
update public.tests_bank set task_type = 'task2'
where id in ('5fa9b7c3-d2c3-48a1-8b9a-b56bf687caec', '11111111-1111-4111-8111-000000000210', '11111111-1111-4111-8111-000000000211',
             '11111111-1111-4111-8111-000000000212', '11111111-1111-4111-8111-000000000213', '11111111-1111-4111-8111-000000000214',
             '11111111-1111-4111-8111-000000000215');

-- Check: should list the Listening row with a long script and no audio_url, and 5 / 4 / 7 Writing rows.
select module, task_type, count(*), max(length(passage_or_prompt)) as longest_text, count(audio_url) as with_audio
from public.tests_bank
where module in ('listening', 'writing')
group by module, task_type
order by module, task_type;
