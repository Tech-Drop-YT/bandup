-- BandUp 9: what each student has already seen, so questions don't repeat.
-- The app picks Quick Band Check sets and daily-plan tests the account hasn't done yet, and
-- keeps this list in step with the phone (src/lib/freshContent.ts). Keys look like
-- "diag:diag-gym" (a Quick Band Check set) or "test:<tests_bank id or sample id>".
-- Safe to run more than once.

create table if not exists public.user_seen_content (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_key text not null check (char_length(item_key) between 3 and 200),
  kind text not null check (kind in ('diag', 'test')),
  times integer not null default 1 check (times >= 0),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

alter table public.user_seen_content enable row level security;

drop policy if exists "seen: own rows select" on public.user_seen_content;
drop policy if exists "seen: own rows insert" on public.user_seen_content;
drop policy if exists "seen: own rows update" on public.user_seen_content;
drop policy if exists "seen: own rows delete" on public.user_seen_content;

create policy "seen: own rows select" on public.user_seen_content for select to authenticated using (user_id = (select auth.uid()));
create policy "seen: own rows insert" on public.user_seen_content for insert to authenticated with check (user_id = (select auth.uid()));
create policy "seen: own rows update" on public.user_seen_content for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "seen: own rows delete" on public.user_seen_content for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.user_seen_content to authenticated;
