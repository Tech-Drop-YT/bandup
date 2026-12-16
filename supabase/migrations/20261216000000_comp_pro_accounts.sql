-- Comped Pro accounts (test / staff accounts that stay on BandUp Pro for good).
--
-- public.users.plan_comp = true pins the account to plan_status 'pro' with no end date.
-- A BEFORE UPDATE trigger re-applies it on every write, so the revenuecat-webhook (or any
-- other backend write) can never downgrade a comped account to 'expired'.
-- The app cannot set plan_comp: it is not in the column grants for anon/authenticated.
--
-- Idempotent: safe to re-run. To comp an account, run (service role / SQL Editor):
--   update public.users set plan_comp = true where id in (select id from auth.users where lower(email) = lower('<email>'));
-- To undo: update public.users set plan_comp = false, plan_status = 'expired' where ...;

alter table public.users add column if not exists plan_comp boolean not null default false;

create or replace function public.keep_comped_plan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.plan_comp then
    new.plan_status := 'pro';
    new.plan_expires_at := null;
    -- Comped accounts never run out of Speaking scoring credits.
    if new.speaking_credits < 100 then
      new.speaking_credits := 999;
    end if;
  elsif tg_op = 'UPDATE' and old.plan_comp and new.plan_status = 'expired' then
    -- Un-comped back to expired: drop the comp credit allowance too.
    new.speaking_credits := 0;
  end if;
  return new;
end;
$$;

drop trigger if exists users_keep_comped_plan on public.users;
create trigger users_keep_comped_plan before insert or update on public.users
  for each row execute function public.keep_comped_plan();
