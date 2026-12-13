-- =============================================
-- AL WORKERS - Migration 3: RLS recursion fix + super admin
-- Run this whole file in Supabase SQL Editor, then refresh the site.
-- Safe to run multiple times.
-- =============================================

-- 1) Rebuild helper functions as SECURITY DEFINER
--    (RLS policies must NEVER query tables directly inside their own policy,
--     otherwise Postgres raises "infinite recursion detected in policy")
create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

create or replace function public.can(p_permission text) returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_admin() or p_permission = any (
    coalesce((select admin_permissions from profiles where id = auth.uid()), '{}')
  )
$$;

grant execute on function public.is_admin() to authenticated, anon;
grant execute on function public.can(text) to authenticated, anon;

-- 2) Rebuild ALL profiles policies (non-recursive only)
drop policy if exists "profiles select" on public.profiles;
drop policy if exists "profiles update" on public.profiles;
drop policy if exists "profiles insert self" on public.profiles;
drop policy if exists "profiles admin update" on public.profiles;

create policy "profiles select" on public.profiles for select using (true);
create policy "profiles insert" on public.profiles for insert with check (id = auth.uid() or public.is_admin());
create policy "profiles update" on public.profiles for update using (id = auth.uid() or public.can('users'));

-- 3) Make sure all required columns exist
alter table public.profiles add column if not exists status_reason text default '';
alter table public.profiles add column if not exists admin_permissions text[] not null default '{}';
alter table public.tasks add column if not exists links jsonb;
alter table public.tasks add column if not exists proof_screenshot_instruction text default '';
alter table public.tasks add column if not exists proof_text_instruction text default '';

-- 4) Promote the Super Admin (idempotent)
update public.profiles set is_admin = true where lower(email) = 'mdleyon611@gmail.com';

-- 5) Re-create the signup trigger function (keeps welcome bonus, referral bonus,
--    and grants Super Admin to mdleyon611@gmail.com on every future signup)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ref_code text;
  referrer_id uuid;
begin
  insert into public.profiles (id, email, name, username, referral_code, balance)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', 'User'),
    coalesce(new.raw_user_meta_data->>'username', 'user' || floor(random()*1000000)::text),
    'AL' || lpad((floor(random()*999999)+1)::text, 6, '0'),
    0.2
  );
  ref_code := new.raw_user_meta_data->>'referral_code';
  if ref_code is not null and ref_code <> '' then
    select id into referrer_id from public.profiles where referral_code = ref_code and id <> new.id;
    if referrer_id is not null then
      update public.profiles set referred_by = referrer_id where id = new.id;
      update public.profiles set balance = balance + 0.1 where id = referrer_id;
      insert into public.transactions ("user", type, amount, note)
        values (referrer_id, 'referral_bonus', 0.1, 'Referral bonus');
    end if;
  end if;
  if lower(new.email) = 'mdleyon611@gmail.com' then
    update public.profiles set is_admin = true where id = new.id;
  end if;
  insert into public.transactions ("user", type, amount, note)
    values (new.id, 'welcome_bonus', 0.2, 'Welcome bonus');
  return new;
end $$;

-- 6) Balance protection trigger (users can never edit their own balance/role)
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    new.balance := old.balance;
    new.is_admin := old.is_admin;
    new.status := old.status;
    new.status_reason := old.status_reason;
    new.referral_code := old.referral_code;
    new.referred_by := old.referred_by;
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profile();

-- 7) Diagnostics: run these SELECTs to confirm everything works
-- select * from profiles where lower(email) = 'mdleyon611@gmail.com';
-- select is_admin();
