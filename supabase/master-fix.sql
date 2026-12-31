-- =====================================================================
-- AL WORKERS - MASTER FIX (idempotent: safe to run multiple times)
-- Run this ONCE in Supabase SQL Editor. Then refresh the website.
-- =====================================================================

create extension if not exists pgcrypto;

grant usage on schema public to anon, authenticated;

-- =====================================================
-- 1) TABLES (created only if missing; existing data untouched)
-- =====================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null default 'User',
  username text not null unique,
  balance numeric not null default 0 check (balance >= 0),
  referral_code text not null unique,
  referred_by uuid references public.profiles(id),
  country text default '',
  city text default '',
  occupation text default '',
  main_device text default '',
  language text default '',
  is_admin boolean not null default false,
  admin_permissions text[] not null default '{}',
  status text not null default 'active' check (status in ('active','restricted','suspended')),
  status_reason text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  poster uuid not null references public.profiles(id),
  title text not null,
  details text not null,
  link text not null default '',
  links jsonb,
  price numeric not null check (price > 0),
  workers int not null check (workers >= 1),
  filled int not null default 0,
  fee numeric not null default 0,
  escrow numeric not null default 0,
  proof_screenshot boolean not null default false,
  proof_text boolean not null default false,
  proof_screenshot_instruction text default '',
  proof_text_instruction text default '',
  status text not null default 'active' check (status in ('active','closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  worker uuid not null references public.profiles(id),
  screenshot_url text default '',
  text_proof text default '',
  status text not null default 'on_review' check (status in ('on_review','approved','rejected')),
  reject_reason text default '',
  created_at timestamptz not null default now(),
  unique (task_id, worker)
);

create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  "user" uuid not null default auth.uid() references public.profiles(id),
  amount numeric not null,
  address text not null,
  status text not null default 'pending' check (status in ('pending','complete','rejected')),
  reason text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.add_fund_requests (
  id uuid primary key default gen_random_uuid(),
  "user" uuid not null default auth.uid() references public.profiles(id),
  amount numeric not null,
  sender_address text default '',
  tx_hash text not null,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  "user" uuid references public.profiles(id),
  type text not null,
  amount numeric not null,
  note text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text not null unique,
  "user" uuid not null default auth.uid() references public.profiles(id),
  subject text not null,
  details text not null,
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.support_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  from_admin boolean not null default false,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.announcement_votes (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  "user" uuid not null references public.profiles(id),
  vote int not null check (vote in (1,-1)),
  unique (announcement_id, "user")
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.profiles(id),
  reported uuid not null references public.profiles(id),
  task_id uuid references public.tasks(id),
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value text not null default ''
);

insert into public.settings (key, value)
values ('rules', '1. Submitting false proof will get you reported.\n2. After 3 reports, admin will take action.\n3. Breaking rules leads to account restriction or suspension.\n4. Minimum withdrawal is 2 USDT. No withdrawal fees.\n5. Task posting fee is 10% of the total task cost.')
on conflict (key) do nothing;

-- =====================================================
-- 2) HELPER FUNCTIONS (SECURITY DEFINER: never recurse in RLS)
-- =====================================================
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

-- =====================================================
-- 3) CORE RPCs (user-side, atomic)
-- =====================================================

-- Post a task (escrow + 10% admin fee, atomic)
-- Post a task (escrow + 10% admin fee, atomic)
DROP FUNCTION IF EXISTS public.post_task(
  text, text, text, numeric, integer, boolean, boolean
);

CREATE OR REPLACE FUNCTION public.post_task(
  p_title text,
  p_details text,
  p_links jsonb,
  p_price numeric,
  p_workers integer,
  p_proof_screenshot boolean,
  p_proof_text boolean,
  p_proof_screenshot_instruction text,
  p_proof_text_instruction text,
  p_category text DEFAULT 'other'::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
  v_total numeric;
  v_fee numeric;
  v_balance numeric;
  v_status text;
  v_first text;
  v_category text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT balance, status
    INTO v_balance, v_status
    FROM public.profiles
   WHERE id = auth.uid()
   FOR UPDATE;

  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Your account is restricted';
  END IF;
  IF p_price IS NULL OR p_price <= 0 OR p_workers IS NULL OR p_workers < 1 THEN
    RAISE EXCEPTION 'Enter a valid price and worker count';
  END IF;
  IF p_price < 0.02 THEN
    RAISE EXCEPTION 'Minimum task reward is 0.02 USDT';
  END IF;

  v_total := p_price * p_workers;
  v_fee := round(v_total * 0.1, 6);
  IF v_balance < v_total + v_fee THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  v_first := COALESCE((p_links -> 0 ->> 'url'), '');
  v_category := CASE
    WHEN p_category IN ('youtube', 'facebook', 'telegram', 'website_visit',
                        'app_install', 'social_media', 'other') THEN p_category
    ELSE 'other'
  END;

  INSERT INTO public.tasks (
    poster, title, details, link, links, price, workers, fee, escrow,
    proof_screenshot, proof_text, proof_screenshot_instruction,
    proof_text_instruction, category
  )
  VALUES (
    auth.uid(), p_title, p_details, v_first, p_links, p_price, p_workers,
    v_fee, v_total + v_fee, p_proof_screenshot, p_proof_text,
    p_proof_screenshot_instruction, p_proof_text_instruction, v_category
  )
  RETURNING id INTO v_id;

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance - (v_total + v_fee)
   WHERE id = auth.uid();

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (auth.uid(), 'task_post', -(v_total + v_fee), p_title);

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (NULL, 'site_fee', v_fee, 'Admin fee: ' || p_title);

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.post_task(
  text, text, jsonb, numeric, integer, boolean, boolean, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_task(
  text, text, jsonb, numeric, integer, boolean, boolean, text, text, text
) TO authenticated;

-- Submit a task (with proof)
create or replace function public.submit_task(p_task uuid, p_screenshot text, p_text text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; t record; v_status text;
begin
  select * into t from tasks where id = p_task;
  if t is null or t.status <> 'active' then raise exception 'Task not available'; end if;
  if t.filled >= t.workers then raise exception 'Task is full'; end if;
  if t.poster = auth.uid() then raise exception 'You cannot submit to your own task'; end if;
  select status into v_status from profiles where id = auth.uid();
  if v_status <> 'active' then raise exception 'Your account is restricted'; end if;
  if t.proof_screenshot and (p_screenshot is null or p_screenshot = '') then raise exception 'Screenshot proof is required'; end if;
  if t.proof_text and (p_text is null or p_text = '') then raise exception 'Text proof is required'; end if;
  insert into submissions (task_id, worker, screenshot_url, text_proof)
  values (p_task, auth.uid(), coalesce(p_screenshot,''), coalesce(p_text,''))
  returning id into v_id;
  return v_id;
end $$;

-- Approve a submission: worker receives the FULL task price
create or replace function public.approve_submission(p_submission uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t record; s record;
begin
  select * into s from submissions where id = p_submission;
  if s is null then raise exception 'Submission not found'; end if;
  select * into t from tasks where id = s.task_id;
  if t.poster <> auth.uid() and not public.is_admin() then raise exception 'Not allowed'; end if;
  if s.status <> 'on_review' then raise exception 'Already processed'; end if;
  update submissions set status = 'approved' where id = p_submission;
  update tasks set filled = filled + 1 where id = t.id;
  if t.filled + 1 >= t.workers then update tasks set status = 'closed' where id = t.id; end if;
  update profiles set balance = balance + t.price where id = s.worker;
  insert into transactions ("user", type, amount, note) values (s.worker, 'task_earning', t.price, t.title);
end $$;

-- Reject a submission with reason (slot is NOT returned, per platform rules)
create or replace function public.reject_submission(p_submission uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare t record; s record;
begin
  select * into s from submissions where id = p_submission;
  if s is null then raise exception 'Submission not found'; end if;
  select * into t from tasks where id = s.task_id;
  if t.poster <> auth.uid() and not public.is_admin() then raise exception 'Not allowed'; end if;
  if s.status <> 'on_review' then raise exception 'Already processed'; end if;
  update submissions set status = 'rejected', reject_reason = p_reason where id = p_submission;
end $$;

-- Withdraw request (min 2 USDT, atomic deduction)
create or replace function public.request_withdrawal(p_amount numeric, p_address text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_balance numeric; v_status text;
begin
  if p_amount < 2 then raise exception 'Minimum withdraw is 2 USDT'; end if;
  select balance, status into v_balance, v_status from profiles where id = auth.uid();
  if v_status <> 'active' then raise exception 'Your account is restricted'; end if;
  if v_balance < p_amount then raise exception 'Insufficient balance'; end if;
  update profiles set balance = balance - p_amount where id = auth.uid();
  insert into withdrawals ("user", amount, address) values (auth.uid(), p_amount, p_address)
  returning id into v_id;
  insert into transactions ("user", type, amount, note) values (auth.uid(), 'withdraw', -p_amount, p_address);
  return v_id;
end $$;

-- Report a worker
create or replace function public.report_user(p_reported uuid, p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into reports (reporter, reported, task_id, reason) values (auth.uid(), p_reported, p_task, p_reason);
end $$;

-- =====================================================
-- 4) ADMIN RPCs (atomic: balance + transaction always in sync)
-- =====================================================

create or replace function public.admin_verify_add_fund(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  if not public.can('add_fund') then raise exception 'Not allowed'; end if;
  select * into f from add_fund_requests where id = p_id;
  if f is null then raise exception 'Request not found'; end if;
  if f.status <> 'pending' then raise exception 'Already processed'; end if;
  update add_fund_requests set status = 'verified' where id = p_id;
  update profiles set balance = balance + f.amount where id = f."user";
  insert into transactions ("user", type, amount, note) values (f."user", 'add_fund', f.amount, f.tx_hash);
end $$;

create or replace function public.admin_reject_add_fund(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  if not public.can('add_fund') then raise exception 'Not allowed'; end if;
  select * into f from add_fund_requests where id = p_id;
  if f is null then raise exception 'Request not found'; end if;
  if f.status <> 'pending' then raise exception 'Already processed'; end if;
  update add_fund_requests set status = 'rejected' where id = p_id;
end $$;

create or replace function public.admin_complete_withdrawal(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  if not public.can('withdrawals') then raise exception 'Not allowed'; end if;
  select * into w from withdrawals where id = p_id;
  if w is null then raise exception 'Request not found'; end if;
  if w.status <> 'pending' then raise exception 'Already processed'; end if;
  update withdrawals set status = 'complete' where id = p_id;
end $$;

create or replace function public.admin_reject_withdrawal(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  if not public.can('withdrawals') then raise exception 'Not allowed'; end if;
  select * into w from withdrawals where id = p_id;
  if w is null then raise exception 'Request not found'; end if;
  if w.status <> 'pending' then raise exception 'Already processed'; end if;
  update withdrawals set status = 'rejected', reason = p_reason where id = p_id;
  update profiles set balance = balance + w.amount where id = w."user";
  insert into transactions ("user", type, amount, note) values (w."user", 'withdraw_refund', w.amount, p_reason);
end $$;

create or replace function public.admin_adjust_balance(p_user uuid, p_amount numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_balance numeric;
begin
  if not public.is_admin() then raise exception 'Only the super admin can adjust balances'; end if;
  if p_amount = 0 then raise exception 'Amount cannot be zero'; end if;
  select balance into v_balance from profiles where id = p_user;
  if v_balance is null then raise exception 'User not found'; end if;
  if v_balance + p_amount < 0 then raise exception 'Balance cannot go negative'; end if;
  update profiles set balance = balance + p_amount where id = p_user;
  insert into transactions ("user", type, amount, note) values (p_user, 'admin_adjust', p_amount, 'Admin: ' || p_note);
end $$;

create or replace function public.admin_set_user_status(p_user uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can('users') then raise exception 'Not allowed'; end if;
  if p_status not in ('active','restricted','suspended') then raise exception 'Invalid status'; end if;
  update profiles set status = p_status, status_reason = coalesce(p_reason, '') where id = p_user;
end $$;

create or replace function public.admin_set_permissions(p_user uuid, p_perms text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the super admin can grant sub-admin permissions'; end if;
  update profiles set admin_permissions = p_perms where id = p_user;
end $$;

create or replace function public.admin_set_rules(p_rules text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can('rules') then raise exception 'Not allowed'; end if;
  insert into settings (key, value) values ('rules', p_rules)
  on conflict (key) do update set value = excluded.value;
end $$;

create or replace function public.admin_post_announcement(p_message text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can('announcements') then raise exception 'Not allowed'; end if;
  insert into announcements (message) values (p_message);
end $$;

-- =====================================================
-- 5) TRIGGERS (signup bootstrap + balance protection)
-- =====================================================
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Protect direct edits: users can never change their own balance/role.
-- Sub-admins WITH the 'users' permission may change status/status_reason.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.bypass_profile_protect', true), '') = 'true' then
    return new;
  end if;
  if not public.is_admin() then
    new.balance := old.balance;
    new.is_admin := old.is_admin;
    new.admin_permissions := old.admin_permissions;
    new.referral_code := old.referral_code;
    new.referred_by := old.referred_by;
    if not public.can('users') then
      new.status := old.status;
      new.status_reason := old.status_reason;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profile();

-- =====================================================
-- 6) ROW LEVEL SECURITY (all policies rebuilt, non-recursive)
-- =====================================================
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.submissions enable row level security;
alter table public.withdrawals enable row level security;
alter table public.add_fund_requests enable row level security;
alter table public.transactions enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_replies enable row level security;
alter table public.announcements enable row level security;
alter table public.announcement_votes enable row level security;
alter table public.reports enable row level security;
alter table public.settings enable row level security;

-- profiles
drop policy if exists "profiles select" on public.profiles;
drop policy if exists "profiles update" on public.profiles;
drop policy if exists "profiles update self" on public.profiles;
drop policy if exists "profiles insert self" on public.profiles;
drop policy if exists "profiles insert" on public.profiles;
drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles select" on public.profiles for select using (true);
create policy "profiles insert" on public.profiles for insert with check (id = auth.uid() or public.is_admin());
create policy "profiles update" on public.profiles for update using (id = auth.uid() or public.can('users'));

-- tasks
drop policy if exists "tasks select" on public.tasks;
drop policy if exists "tasks insert" on public.tasks;
drop policy if exists "tasks update" on public.tasks;
drop policy if exists "tasks delete" on public.tasks;
create policy "tasks select" on public.tasks for select using (true);
create policy "tasks insert" on public.tasks for insert with check (poster = auth.uid());
create policy "tasks update" on public.tasks for update using (poster = auth.uid() or public.can('tasks') or public.is_admin());
create policy "tasks delete" on public.tasks for delete using (poster = auth.uid() or public.is_admin());

-- submissions
drop policy if exists "submissions select" on public.submissions;
drop policy if exists "submissions insert" on public.submissions;
drop policy if exists "submissions update" on public.submissions;
create policy "submissions select" on public.submissions for select using (
  worker = auth.uid()
  or exists (select 1 from public.tasks t where t.id = task_id and t.poster = auth.uid())
  or public.can('tasks')
);
create policy "submissions insert" on public.submissions for insert with check (worker = auth.uid());
create policy "submissions update" on public.submissions for update using (
  exists (select 1 from public.tasks t where t.id = task_id and t.poster = auth.uid())
  or public.can('tasks')
);

-- withdrawals
drop policy if exists "withdrawals select" on public.withdrawals;
drop policy if exists "withdrawals insert" on public.withdrawals;
drop policy if exists "withdrawals update" on public.withdrawals;
create policy "withdrawals select" on public.withdrawals for select using ("user" = auth.uid() or public.can('withdrawals'));
create policy "withdrawals insert" on public.withdrawals for insert with check ("user" = auth.uid());
create policy "withdrawals update" on public.withdrawals for update using (public.can('withdrawals'));

-- add_fund_requests
drop policy if exists "funds select" on public.add_fund_requests;
drop policy if exists "funds insert" on public.add_fund_requests;
drop policy if exists "funds update" on public.add_fund_requests;
drop policy if exists "add_fund select" on public.add_fund_requests;
drop policy if exists "add_fund insert" on public.add_fund_requests;
drop policy if exists "add_fund update" on public.add_fund_requests;
create policy "funds select" on public.add_fund_requests for select using ("user" = auth.uid() or public.can('add_fund'));
create policy "funds insert" on public.add_fund_requests for insert with check ("user" = auth.uid());
create policy "funds update" on public.add_fund_requests for update using (public.can('add_fund'));

-- transactions
drop policy if exists "transactions select" on public.transactions;
create policy "transactions select" on public.transactions for select using ("user" = auth.uid() or public.is_admin());

-- support_tickets
drop policy if exists "tickets select" on public.support_tickets;
drop policy if exists "tickets insert" on public.support_tickets;
drop policy if exists "tickets update" on public.support_tickets;
create policy "tickets select" on public.support_tickets for select using ("user" = auth.uid() or public.can('support'));
create policy "tickets insert" on public.support_tickets for insert with check ("user" = auth.uid());
create policy "tickets update" on public.support_tickets for update using ("user" = auth.uid() or public.can('support'));

-- support_replies
drop policy if exists "replies select" on public.support_replies;
drop policy if exists "replies insert" on public.support_replies;
create policy "replies select" on public.support_replies for select using (
  exists (select 1 from public.support_tickets st where st.id = ticket_id and st."user" = auth.uid())
  or public.can('support')
);
create policy "replies insert" on public.support_replies for insert with check (
  (from_admin and public.can('support'))
  or (not from_admin and exists (select 1 from public.support_tickets st where st.id = ticket_id and st."user" = auth.uid()))
);

-- announcements
drop policy if exists "announcements select" on public.announcements;
drop policy if exists "announcements insert" on public.announcements;
drop policy if exists "announcements delete" on public.announcements;
create policy "announcements select" on public.announcements for select using (true);
create policy "announcements insert" on public.announcements for insert with check (public.can('announcements'));
create policy "announcements delete" on public.announcements for delete using (public.can('announcements'));

-- announcement_votes
drop policy if exists "votes select" on public.announcement_votes;
drop policy if exists "votes insert" on public.announcement_votes;
drop policy if exists "votes delete" on public.announcement_votes;
create policy "votes select" on public.announcement_votes for select using (true);
create policy "votes insert" on public.announcement_votes for insert with check ("user" = auth.uid());
create policy "votes delete" on public.announcement_votes for delete using ("user" = auth.uid());

-- reports
drop policy if exists "reports select" on public.reports;
drop policy if exists "reports insert" on public.reports;
create policy "reports select" on public.reports for select using (public.can('reports'));
create policy "reports insert" on public.reports for insert with check (reporter = auth.uid());

-- settings
drop policy if exists "settings select" on public.settings;
drop policy if exists "settings write" on public.settings;
create policy "settings select" on public.settings for select using (true);
create policy "settings write" on public.settings for all using (public.can('rules')) with check (public.can('rules'));

-- =====================================================
-- 7) GRANTS
-- =====================================================
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;

grant execute on function public.is_admin() to authenticated, anon;
grant execute on function public.can(text) to authenticated, anon;
revoke all on function public.post_task(text, text, jsonb, numeric, integer, boolean, boolean, text, text, text) from public, anon;
grant execute on function public.post_task(text, text, jsonb, numeric, integer, boolean, boolean, text, text, text) to authenticated;
grant execute on function public.submit_task(uuid, text, text) to authenticated;
grant execute on function public.approve_submission(uuid) to authenticated;
grant execute on function public.reject_submission(uuid, text) to authenticated;
grant execute on function public.request_withdrawal(numeric, text) to authenticated;
grant execute on function public.report_user(uuid, uuid, text) to authenticated;
grant execute on function public.admin_verify_add_fund(uuid) to authenticated;
grant execute on function public.admin_reject_add_fund(uuid) to authenticated;
grant execute on function public.admin_complete_withdrawal(uuid) to authenticated;
grant execute on function public.admin_reject_withdrawal(uuid, text) to authenticated;
grant execute on function public.admin_adjust_balance(uuid, numeric, text) to authenticated;
grant execute on function public.admin_set_user_status(uuid, text, text) to authenticated;
grant execute on function public.admin_set_permissions(uuid, text[]) to authenticated;
grant execute on function public.admin_set_rules(text) to authenticated;
grant execute on function public.admin_post_announcement(text) to authenticated;

-- =====================================================
-- 8) SUPER ADMIN
-- =====================================================
update public.profiles set is_admin = true where lower(email) = 'mdleyon611@gmail.com';

-- =====================================================
-- 9) BALANCE REPAIR (ledger = transactions is authoritative)
--    Only increases balances that were under-credited (e.g. the
--    add-fund approval bug). It never decreases a balance.
--    Preview first with the SELECT, the UPDATE below fixes them.
-- =====================================================
-- Preview:
-- select p.username, p.balance as current_balance,
--        coalesce((select sum(t.amount) from transactions t where t."user" = p.id), 0) as ledger_balance
-- from profiles p;

update public.profiles p
set balance = ledger.total
from (
  select t."user" as uid, sum(t.amount) as total
  from transactions t
  group by t."user"
) ledger
where p.id = ledger.uid
  and ledger.total > p.balance + 0.009;   -- only fix upward

-- =====================================================
-- DONE. Refresh the website. All balances, fees (10%),
-- RLS and RPCs are now consistent.
-- =====================================================


-- AL Workers Phase 07: Support Center & Helpdesk
-- Additive and safe to re-run. Preserves existing tickets and conversations.

alter table public.profiles
  add column if not exists admin_permissions text[] not null default '{}';

alter table public.support_tickets
  add column if not exists category text not null default 'general',
  add column if not exists attachment_path text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_category_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_category_check
      check (category in ('payment', 'task', 'account', 'general'));
  end if;
end $$;

create or replace function public.can(p_permission text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_admin() or p_permission = any (
    coalesce((select admin_permissions from public.profiles where id = auth.uid()), '{}')
  )
$$;

-- Private screenshot proofs: owners upload; workers, task posters and task-authorized admins read.
create or replace function public.proof_object_path(p_value text)
returns text
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_path text;
begin
  if p_value is null or pg_catalog.btrim(p_value) = '' then
    return null;
  end if;

  if pg_catalog.strpos(p_value, '/storage/v1/object/') > 0 then
    v_path := pg_catalog.split_part(p_value, '/storage/v1/object/', 2);
    v_path := pg_catalog.split_part(v_path, '?', 1);
    v_path := pg_catalog.regexp_replace(v_path, '^(public|sign|authenticated)/proofs/', '');
  else
    v_path := pg_catalog.ltrim(pg_catalog.btrim(p_value), '/');
  end if;

  if v_path is null or v_path = '' or v_path ~ '(^|/)\.\.?(/|$)' then
    return null;
  end if;

  return v_path;
end;
$$;

revoke all on function public.proof_object_path(text) from public, anon;
grant execute on function public.proof_object_path(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'proofs',
  'proofs',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "proofs public read" on storage.objects;
drop policy if exists "proofs upload" on storage.objects;
drop policy if exists "proofs delete" on storage.objects;
drop policy if exists "proofs authorized read" on storage.objects;
drop policy if exists "proofs owner upload" on storage.objects;

create policy "proofs authorized read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'proofs'
  and (select auth.uid()) is not null
  and exists (
    select 1
    from public.submissions as s
    join public.tasks as t on t.id = s.task_id
    where public.proof_object_path(s.screenshot_url) = storage.objects.name
      and (
        (storage.foldername(storage.objects.name))[1] = s.worker::text
        or (
          (storage.foldername(storage.objects.name))[1] = 'proofs'
          and (storage.foldername(storage.objects.name))[2] = s.worker::text
        )
      )
      and (
        s.worker = (select auth.uid())
        or t.poster = (select auth.uid())
        or public.can('tasks')
      )
  )
);

create policy "proofs owner upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'proofs'
  and (select auth.uid()) is not null
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~* '\.(png|jpe?g|webp|gif)
  'support-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "support attachments read" on storage.objects;
create policy "support attachments read"
on storage.objects for select
to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can('support')
  )
);

drop policy if exists "support attachments upload" on storage.objects;
create policy "support attachments upload"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'support-attachments'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "support attachments delete" on storage.objects;
create policy "support attachments delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can('support')
  )
);


-- Phase 09 Admin Control Center (included for fresh master-fix installs).
-- =====================================================================
-- AL Workers Phase 09: Admin Control Center
-- Additive and idempotent. Run after migration-8-support-center.sql.
-- This migration does NOT alter balances, campaign fees, or refund rules.
-- =====================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_permissions text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS status_reason text NOT NULL DEFAULT '';

-- Critical privilege-escalation fix: a normal user or sub-admin must never
-- be able to grant themselves admin_permissions through profiles UPDATE.
CREATE OR REPLACE FUNCTION public.protect_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Only trusted SECURITY DEFINER RPCs set this transaction-local bypass flag.
  -- Normal API updates still have all protected fields restored below.
  IF COALESCE(current_setting('app.bypass_profile_protect', true), '') = 'true' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    NEW.balance := OLD.balance;
    NEW.is_admin := OLD.is_admin;
    NEW.admin_permissions := OLD.admin_permissions;
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by := OLD.referred_by;

    IF NOT public.can('users') THEN
      NEW.status := OLD.status;
      NEW.status_reason := OLD.status_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect ON public.profiles;
CREATE TRIGGER profiles_protect
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile();

-- Normalize the permission grant surface. Only the super-admin RPC can
-- assign these allow-listed permissions.
CREATE OR REPLACE FUNCTION public.admin_set_permissions(
  p_user uuid,
  p_perms text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := ARRAY[
    'withdrawals', 'add_fund', 'tasks', 'users', 'support',
    'announcements', 'reports', 'rules', 'audit_logs',
    'referrals', 'platform_settings'
  ];
  v_requested text[] := COALESCE(p_perms, ARRAY[]::text[]);
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the super admin can grant sub-admin permissions';
  END IF;
  IF p_user IS NULL OR p_user = auth.uid() THEN
    RAISE EXCEPTION 'Choose another account to manage';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user) THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND is_admin) THEN
    RAISE EXCEPTION 'Super-admin permissions cannot be changed here';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM unnest(v_requested) AS requested(permission)
     WHERE requested.permission <> ALL(v_allowed)
  ) THEN
    RAISE EXCEPTION 'One or more permissions are not supported';
  END IF;

  UPDATE public.profiles
     SET admin_permissions = ARRAY(
       SELECT DISTINCT requested.permission
         FROM unnest(v_requested) AS requested(permission)
        ORDER BY requested.permission
     )
   WHERE id = p_user;
END;
$$;

-- Dedicated admin task moderation. It does not cancel campaigns or issue
-- refunds; refunds remain governed by the poster-only cancellation RPC.
CREATE OR REPLACE FUNCTION public.admin_set_task_paused(
  p_task uuid,
  p_paused boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = p_task
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF p_paused THEN
    IF v_task.status = 'paused' THEN
      RETURN 'paused';
    END IF;
    IF v_task.status <> 'active' THEN
      RAISE EXCEPTION 'Only an active task can be paused';
    END IF;
    v_status := 'paused';
  ELSE
    IF v_task.status = 'active' THEN
      RETURN 'active';
    END IF;
    IF v_task.status <> 'paused' THEN
      RAISE EXCEPTION 'Only a paused task can be resumed';
    END IF;
    v_status := CASE
      WHEN v_task.filled >= v_task.workers THEN 'closed'
      ELSE 'active'
    END;
  END IF;

  UPDATE public.tasks SET status = v_status WHERE id = p_task;
  RETURN v_status;
END;
$$;

-- Let task-permission admins review proofs without making them campaign owners.
CREATE OR REPLACE FUNCTION public.approve_submission(p_submission uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission public.submissions%ROWTYPE;
  v_task public.tasks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT * INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id;

  IF v_task.poster <> auth.uid() AND NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.submissions
     SET status = 'approved'
   WHERE id = p_submission AND status = 'on_review';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance + v_task.price
   WHERE id = v_submission.worker;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker profile not found';
  END IF;

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (v_submission.worker, 'task_earning', v_task.price, v_task.title);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_submission(
  p_submission uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission public.submissions%ROWTYPE;
  v_task public.tasks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT * INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id
   FOR UPDATE;

  IF v_task.poster <> auth.uid() AND NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;
  IF length(trim(COALESCE(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  UPDATE public.submissions
     SET status = 'rejected',
         reject_reason = trim(p_reason)
   WHERE id = p_submission AND status = 'on_review';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.tasks
     SET filled = GREATEST(filled - 1, 0)
   WHERE id = v_task.id;

  UPDATE public.tasks
     SET status = 'active'
   WHERE id = v_task.id
     AND status = 'closed'
     AND filled < workers;
END;
$$;

-- Support actions are permission-checked server-side; the UI never writes
-- admin replies or status changes directly to the tables.
CREATE OR REPLACE FUNCTION public.admin_support_reply(
  p_ticket uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('support') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 4000 THEN
    RAISE EXCEPTION 'Reply must contain 1 to 4000 characters';
  END IF;

  SELECT status INTO v_status
    FROM public.support_tickets
   WHERE id = p_ticket
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'Reopen the ticket before replying';
  END IF;

  INSERT INTO public.support_replies (ticket_id, message, from_admin)
  VALUES (p_ticket, v_message, true);

  UPDATE public.support_tickets
     SET status = 'answered'
   WHERE id = p_ticket;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_support_set_ticket_status(
  p_ticket uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('support') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_status NOT IN ('open', 'answered', 'closed') THEN
    RAISE EXCEPTION 'Invalid ticket status';
  END IF;

  UPDATE public.support_tickets
     SET status = p_status
   WHERE id = p_ticket;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
END;
$$;

DROP POLICY IF EXISTS "tickets select" ON public.support_tickets;
CREATE POLICY "tickets select"
ON public.support_tickets FOR SELECT
USING ("user" = auth.uid() OR public.can('support'));

DROP POLICY IF EXISTS "tickets update" ON public.support_tickets;
CREATE POLICY "tickets update"
ON public.support_tickets FOR UPDATE
USING ("user" = auth.uid() OR public.can('support'))
WITH CHECK ("user" = auth.uid() OR public.can('support'));

DROP POLICY IF EXISTS "replies select" ON public.support_replies;
CREATE POLICY "replies select"
ON public.support_replies FOR SELECT
USING (
  public.can('support')
  OR EXISTS (
    SELECT 1 FROM public.support_tickets st
     WHERE st.id = ticket_id AND st."user" = auth.uid()
  )
);

DROP POLICY IF EXISTS "replies insert" ON public.support_replies;
CREATE POLICY "replies insert"
ON public.support_replies FOR INSERT
WITH CHECK (
  (from_admin AND public.can('support'))
  OR (
    NOT from_admin
    AND EXISTS (
      SELECT 1 FROM public.support_tickets st
       WHERE st.id = ticket_id AND st."user" = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "reports select" ON public.reports;
CREATE POLICY "reports select"
ON public.reports FOR SELECT
USING (public.can('reports'));

-- Announcements are managed via checked RPCs, with audit events on create/edit/delete.
CREATE OR REPLACE FUNCTION public.admin_update_announcement(
  p_id uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 3000 THEN
    RAISE EXCEPTION 'Announcement must contain 1 to 3000 characters';
  END IF;

  UPDATE public.announcements
     SET message = v_message
   WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Announcement not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_announcement(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  DELETE FROM public.announcements WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Announcement not found';
  END IF;
END;
$$;

-- Read-only, privacy-conscious admin summaries. No phone, address, email,
-- support text, task proof or financial transaction notes are returned.
CREATE OR REPLACE FUNCTION public.admin_get_referral_summary()
RETURNS TABLE (
  referrer_id uuid,
  username text,
  referral_code text,
  referred_count bigint,
  referral_bonus numeric,
  last_referral_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('referrals') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.referral_code,
    (SELECT count(*)::bigint FROM public.profiles r WHERE r.referred_by = p.id),
    COALESCE((
      SELECT sum(tx.amount)
        FROM public.transactions tx
       WHERE tx."user" = p.id AND tx.type = 'referral_bonus'
    ), 0::numeric),
    (SELECT max(r.created_at) FROM public.profiles r WHERE r.referred_by = p.id)
  FROM public.profiles p
  WHERE EXISTS (SELECT 1 FROM public.profiles r WHERE r.referred_by = p.id)
     OR EXISTS (
       SELECT 1 FROM public.transactions tx
        WHERE tx."user" = p.id AND tx.type = 'referral_bonus'
     )
  ORDER BY 4 DESC, 6 DESC NULLS LAST
  LIMIT 500;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_user_role_summary()
RETURNS TABLE (
  user_id uuid,
  tasks_posted bigint,
  submissions_made bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('users') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    (SELECT count(*)::bigint FROM public.tasks t WHERE t.poster = p.id),
    (SELECT count(*)::bigint FROM public.submissions s WHERE s.worker = p.id)
  FROM public.profiles p
  ORDER BY p.created_at DESC
  LIMIT 5000;
END;
$$;

-- Admin-managed categories are limited to the category IDs already supported
-- by the Worker and Advertiser interfaces.
CREATE OR REPLACE FUNCTION public.admin_update_task_categories(p_categories text[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := ARRAY[
    'youtube', 'facebook', 'telegram', 'website_visit',
    'app_install', 'social_media', 'other'
  ];
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('platform_settings') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_categories IS NULL OR cardinality(p_categories) < 1 OR cardinality(p_categories) > 7 THEN
    RAISE EXCEPTION 'Select between 1 and 7 categories';
  END IF;
  IF NOT ('other' = ANY(p_categories)) THEN
    RAISE EXCEPTION 'The Other category must remain enabled';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(p_categories) AS category(value)
     WHERE category.value <> ALL(v_allowed)
  ) THEN
    RAISE EXCEPTION 'Unsupported category';
  END IF;
  IF cardinality(p_categories) <> (
    SELECT count(DISTINCT value)::integer FROM unnest(p_categories) AS category(value)
  ) THEN
    RAISE EXCEPTION 'Duplicate categories are not allowed';
  END IF;

  INSERT INTO public.settings (key, value)
  VALUES ('task_categories', to_jsonb(p_categories)::text)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END;
$$;

-- Immutable, append-only audit table. Authenticated clients can only read it
-- when granted the audit_logs permission; writes happen through DB triggers.
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx
  ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_actor_id_idx
  ON public.admin_audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_entity_idx
  ON public.admin_audit_logs (entity_type, entity_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;
GRANT SELECT ON public.admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS "admin audit logs read" ON public.admin_audit_logs;
CREATE POLICY "admin audit logs read"
ON public.admin_audit_logs FOR SELECT
TO authenticated
USING (public.is_admin() OR public.can('audit_logs'));

CREATE OR REPLACE FUNCTION public.capture_admin_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_before jsonb;
  v_after jsonb;
  v_action text;
  v_entity_id text;
  v_metadata jsonb := '{}'::jsonb;
  v_owner uuid;
  v_key text;
BEGIN
  IF v_actor IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_before := to_jsonb(OLD);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_after := to_jsonb(NEW);
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'profiles' THEN
      v_entity_id := COALESCE(v_after->>'id', v_before->>'id');
      IF TG_OP = 'UPDATE'
         AND v_entity_id IS DISTINCT FROM v_actor::text
         AND (public.is_admin() OR public.can('users')) THEN
        IF v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
          v_action := 'profile.status_changed';
          v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
        ELSIF v_before->>'balance' IS DISTINCT FROM v_after->>'balance' THEN
          v_action := 'profile.balance_changed';
          v_metadata := jsonb_build_object('balance_changed', true);
        ELSIF v_before->'admin_permissions' IS DISTINCT FROM v_after->'admin_permissions' THEN
          v_action := 'profile.permissions_changed';
          v_metadata := jsonb_build_object('permissions_changed', true);
        ELSIF v_before->>'is_admin' IS DISTINCT FROM v_after->>'is_admin' THEN
          v_action := 'profile.admin_role_changed';
          v_metadata := jsonb_build_object('admin_role_changed', true);
        END IF;
      END IF;

    WHEN 'tasks' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('tasks')
         AND (v_after->>'poster')::uuid <> v_actor THEN
        v_action := 'task.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'submissions' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
        SELECT poster INTO v_owner
          FROM public.tasks
         WHERE id = (v_after->>'task_id')::uuid;
        IF v_owner IS DISTINCT FROM v_actor AND public.can('tasks') THEN
          v_action := 'submission.reviewed';
          v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
        END IF;
      END IF;

    WHEN 'withdrawals' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('withdrawals')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'withdrawal.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'add_fund_requests' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('add_fund')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'deposit.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'support_tickets' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('support')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'support.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'support_replies' THEN
      v_entity_id := v_after->>'ticket_id';
      IF TG_OP = 'INSERT'
         AND COALESCE((v_after->>'from_admin')::boolean, false)
         AND public.can('support') THEN
        v_action := 'support.reply_sent';
        v_metadata := jsonb_build_object('reply_created', true);
      END IF;

    WHEN 'announcements' THEN
      v_entity_id := COALESCE(v_after->>'id', v_before->>'id');
      IF public.can('announcements') THEN
        IF TG_OP = 'INSERT' THEN
          v_action := 'announcement.created';
        ELSIF TG_OP = 'UPDATE' AND v_before->>'message' IS DISTINCT FROM v_after->>'message' THEN
          v_action := 'announcement.edited';
        ELSIF TG_OP = 'DELETE' THEN
          v_action := 'announcement.deleted';
        END IF;
      END IF;

    WHEN 'settings' THEN
      v_key := COALESCE(v_after->>'key', v_before->>'key');
      v_entity_id := v_key;
      IF (
        public.is_admin()
        OR public.can('platform_settings')
        OR public.can('rules')
        OR public.can('add_fund')
        OR public.can('withdrawals')
      ) THEN
        IF v_key IN ('rules', 'task_categories', 'usdt_bdt_rate', 'bkash_number', 'nagad_number', 'bkash_enabled', 'nagad_enabled') THEN
          IF TG_OP = 'INSERT' THEN
            v_action := 'setting.created';
          ELSIF TG_OP = 'DELETE' THEN
            v_action := 'setting.deleted';
          ELSIF v_before->>'value' IS DISTINCT FROM v_after->>'value' THEN
            v_action := 'setting.updated';
          END IF;
          v_metadata := jsonb_build_object('key', v_key, 'value_changed', true);
        END IF;
      END IF;
  END CASE;

  IF v_action IS NOT NULL THEN
    INSERT INTO public.admin_audit_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, TG_TABLE_NAME, v_entity_id, v_metadata);
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_audit_profiles ON public.profiles;
CREATE TRIGGER admin_audit_profiles
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_tasks ON public.tasks;
CREATE TRIGGER admin_audit_tasks
AFTER UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_submissions ON public.submissions;
CREATE TRIGGER admin_audit_submissions
AFTER UPDATE ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_withdrawals ON public.withdrawals;
CREATE TRIGGER admin_audit_withdrawals
AFTER UPDATE ON public.withdrawals
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_add_funds ON public.add_fund_requests;
CREATE TRIGGER admin_audit_add_funds
AFTER UPDATE ON public.add_fund_requests
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_support_tickets ON public.support_tickets;
CREATE TRIGGER admin_audit_support_tickets
AFTER UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_support_replies ON public.support_replies;
CREATE TRIGGER admin_audit_support_replies
AFTER INSERT ON public.support_replies
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_announcements ON public.announcements;
CREATE TRIGGER admin_audit_announcements
AFTER INSERT OR UPDATE OR DELETE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_settings ON public.settings;
CREATE TRIGGER admin_audit_settings
AFTER INSERT OR UPDATE OR DELETE ON public.settings
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

GRANT EXECUTE ON FUNCTION public.admin_set_permissions(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_task_paused(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_submission(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_submission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_support_reply(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_support_set_ticket_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_announcement(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_announcement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_referral_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_user_role_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_task_categories(text[]) TO authenticated;

-- Initial category configuration. Existing user data and balances are untouched.
INSERT INTO public.settings (key, value)
VALUES ('task_categories', '["youtube","facebook","telegram","website_visit","app_install","social_media","other"]')
ON CONFLICT (key) DO NOTHING;


-- AL Workers Phase 12 — Security hardening
-- Apply AFTER migration-9-admin-control-center.sql.
-- Idempotent. Does not change balances, payment limits, fees, escrow, or ledger rows.

-- Private profile records are visible only to the owner and admins with user-management permission.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles select" ON public.profiles;
DROP POLICY IF EXISTS "profiles update" ON public.profiles;
DROP POLICY IF EXISTS "profiles select own or authorized admins" ON public.profiles;
DROP POLICY IF EXISTS "profiles update own or authorized admins" ON public.profiles;

CREATE POLICY "profiles select own or authorized admins"
ON public.profiles FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = id OR public.can('users'));

CREATE POLICY "profiles update own or authorized admins"
ON public.profiles FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = id OR public.can('users'))
WITH CHECK ((SELECT auth.uid()) = id OR public.can('users'));

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.profiles TO authenticated;

-- Public-facing surfaces need only a stable profile id and username.
-- This deliberately owner-privileged, security-barrier view exposes no PII,
-- balance, referral data, account state, contact details or admin fields.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT id, username
FROM public.profiles;

REVOKE ALL ON TABLE public.public_profiles FROM PUBLIC;
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated;

-- Announcement votes are private per user; public pages receive aggregate counts only.
ALTER TABLE public.announcement_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "votes select" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes insert" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes update" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes delete" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes select own" ON public.announcement_votes;

CREATE POLICY "votes select own"
ON public.announcement_votes FOR SELECT TO authenticated
USING ("user" = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.announcement_votes FROM anon, authenticated;
GRANT SELECT ON TABLE public.announcement_votes TO authenticated;

CREATE OR REPLACE FUNCTION public.get_announcement_vote_summary()
RETURNS TABLE (
  announcement_id uuid,
  upvotes bigint,
  downvotes bigint,
  my_vote integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    v.announcement_id,
    count(*) FILTER (WHERE v.vote = 1)::bigint AS upvotes,
    count(*) FILTER (WHERE v.vote = -1)::bigint AS downvotes,
    max(v.vote) FILTER (WHERE v."user" = (SELECT auth.uid()))::integer AS my_vote
  FROM public.announcement_votes AS v
  GROUP BY v.announcement_id;
$$;

CREATE OR REPLACE FUNCTION public.set_announcement_vote(
  p_announcement uuid,
  p_vote integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_announcement IS NULL THEN
    RAISE EXCEPTION 'Announcement is required';
  END IF;

  IF p_vote IS NULL THEN
    DELETE FROM public.announcement_votes
    WHERE announcement_id = p_announcement AND "user" = auth.uid();
    RETURN;
  END IF;

  IF p_vote NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Vote must be 1 or -1';
  END IF;

  INSERT INTO public.announcement_votes (announcement_id, "user", vote)
  VALUES (p_announcement, auth.uid(), p_vote)
  ON CONFLICT (announcement_id, "user")
  DO UPDATE SET vote = EXCLUDED.vote;
END;
$$;

REVOKE ALL ON FUNCTION public.get_announcement_vote_summary() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_announcement_vote(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_announcement_vote_summary() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_announcement_vote(uuid, integer) TO authenticated;

-- Referral history returns only the current user's referred usernames and dates.
CREATE OR REPLACE FUNCTION public.get_my_referrals()
RETURNS TABLE (username text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.username, p.created_at
  FROM public.profiles AS p
  WHERE auth.uid() IS NOT NULL
    AND p.referred_by = (SELECT auth.uid())
  ORDER BY p.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_referrals() TO authenticated;

NOTIFY pgrst, 'reload schema';

  and lower(coalesce(metadata->>'mimetype', '')) in (
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif'
  )
);

-- Deliberately no DELETE or UPDATE policy: proof objects cannot be replaced or removed by clients.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'support-attachments',
  'support-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "support attachments read" on storage.objects;
create policy "support attachments read"
on storage.objects for select
to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can('support')
  )
);

drop policy if exists "support attachments upload" on storage.objects;
create policy "support attachments upload"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'support-attachments'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "support attachments delete" on storage.objects;
create policy "support attachments delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can('support')
  )
);


-- Phase 09 Admin Control Center (included for fresh master-fix installs).
-- =====================================================================
-- AL Workers Phase 09: Admin Control Center
-- Additive and idempotent. Run after migration-8-support-center.sql.
-- This migration does NOT alter balances, campaign fees, or refund rules.
-- =====================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_permissions text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS status_reason text NOT NULL DEFAULT '';

-- Critical privilege-escalation fix: a normal user or sub-admin must never
-- be able to grant themselves admin_permissions through profiles UPDATE.
CREATE OR REPLACE FUNCTION public.protect_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Only trusted SECURITY DEFINER RPCs set this transaction-local bypass flag.
  -- Normal API updates still have all protected fields restored below.
  IF COALESCE(current_setting('app.bypass_profile_protect', true), '') = 'true' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    NEW.balance := OLD.balance;
    NEW.is_admin := OLD.is_admin;
    NEW.admin_permissions := OLD.admin_permissions;
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by := OLD.referred_by;

    IF NOT public.can('users') THEN
      NEW.status := OLD.status;
      NEW.status_reason := OLD.status_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect ON public.profiles;
CREATE TRIGGER profiles_protect
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile();

-- Normalize the permission grant surface. Only the super-admin RPC can
-- assign these allow-listed permissions.
CREATE OR REPLACE FUNCTION public.admin_set_permissions(
  p_user uuid,
  p_perms text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := ARRAY[
    'withdrawals', 'add_fund', 'tasks', 'users', 'support',
    'announcements', 'reports', 'rules', 'audit_logs',
    'referrals', 'platform_settings'
  ];
  v_requested text[] := COALESCE(p_perms, ARRAY[]::text[]);
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the super admin can grant sub-admin permissions';
  END IF;
  IF p_user IS NULL OR p_user = auth.uid() THEN
    RAISE EXCEPTION 'Choose another account to manage';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user) THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND is_admin) THEN
    RAISE EXCEPTION 'Super-admin permissions cannot be changed here';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM unnest(v_requested) AS requested(permission)
     WHERE requested.permission <> ALL(v_allowed)
  ) THEN
    RAISE EXCEPTION 'One or more permissions are not supported';
  END IF;

  UPDATE public.profiles
     SET admin_permissions = ARRAY(
       SELECT DISTINCT requested.permission
         FROM unnest(v_requested) AS requested(permission)
        ORDER BY requested.permission
     )
   WHERE id = p_user;
END;
$$;

-- Dedicated admin task moderation. It does not cancel campaigns or issue
-- refunds; refunds remain governed by the poster-only cancellation RPC.
CREATE OR REPLACE FUNCTION public.admin_set_task_paused(
  p_task uuid,
  p_paused boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = p_task
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF p_paused THEN
    IF v_task.status = 'paused' THEN
      RETURN 'paused';
    END IF;
    IF v_task.status <> 'active' THEN
      RAISE EXCEPTION 'Only an active task can be paused';
    END IF;
    v_status := 'paused';
  ELSE
    IF v_task.status = 'active' THEN
      RETURN 'active';
    END IF;
    IF v_task.status <> 'paused' THEN
      RAISE EXCEPTION 'Only a paused task can be resumed';
    END IF;
    v_status := CASE
      WHEN v_task.filled >= v_task.workers THEN 'closed'
      ELSE 'active'
    END;
  END IF;

  UPDATE public.tasks SET status = v_status WHERE id = p_task;
  RETURN v_status;
END;
$$;

-- Let task-permission admins review proofs without making them campaign owners.
CREATE OR REPLACE FUNCTION public.approve_submission(p_submission uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission public.submissions%ROWTYPE;
  v_task public.tasks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT * INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id;

  IF v_task.poster <> auth.uid() AND NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.submissions
     SET status = 'approved'
   WHERE id = p_submission AND status = 'on_review';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance + v_task.price
   WHERE id = v_submission.worker;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker profile not found';
  END IF;

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (v_submission.worker, 'task_earning', v_task.price, v_task.title);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_submission(
  p_submission uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission public.submissions%ROWTYPE;
  v_task public.tasks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT * INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id
   FOR UPDATE;

  IF v_task.poster <> auth.uid() AND NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;
  IF length(trim(COALESCE(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  UPDATE public.submissions
     SET status = 'rejected',
         reject_reason = trim(p_reason)
   WHERE id = p_submission AND status = 'on_review';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.tasks
     SET filled = GREATEST(filled - 1, 0)
   WHERE id = v_task.id;

  UPDATE public.tasks
     SET status = 'active'
   WHERE id = v_task.id
     AND status = 'closed'
     AND filled < workers;
END;
$$;

-- Support actions are permission-checked server-side; the UI never writes
-- admin replies or status changes directly to the tables.
CREATE OR REPLACE FUNCTION public.admin_support_reply(
  p_ticket uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('support') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 4000 THEN
    RAISE EXCEPTION 'Reply must contain 1 to 4000 characters';
  END IF;

  SELECT status INTO v_status
    FROM public.support_tickets
   WHERE id = p_ticket
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'Reopen the ticket before replying';
  END IF;

  INSERT INTO public.support_replies (ticket_id, message, from_admin)
  VALUES (p_ticket, v_message, true);

  UPDATE public.support_tickets
     SET status = 'answered'
   WHERE id = p_ticket;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_support_set_ticket_status(
  p_ticket uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('support') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_status NOT IN ('open', 'answered', 'closed') THEN
    RAISE EXCEPTION 'Invalid ticket status';
  END IF;

  UPDATE public.support_tickets
     SET status = p_status
   WHERE id = p_ticket;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
END;
$$;

DROP POLICY IF EXISTS "tickets select" ON public.support_tickets;
CREATE POLICY "tickets select"
ON public.support_tickets FOR SELECT
USING ("user" = auth.uid() OR public.can('support'));

DROP POLICY IF EXISTS "tickets update" ON public.support_tickets;
CREATE POLICY "tickets update"
ON public.support_tickets FOR UPDATE
USING ("user" = auth.uid() OR public.can('support'))
WITH CHECK ("user" = auth.uid() OR public.can('support'));

DROP POLICY IF EXISTS "replies select" ON public.support_replies;
CREATE POLICY "replies select"
ON public.support_replies FOR SELECT
USING (
  public.can('support')
  OR EXISTS (
    SELECT 1 FROM public.support_tickets st
     WHERE st.id = ticket_id AND st."user" = auth.uid()
  )
);

DROP POLICY IF EXISTS "replies insert" ON public.support_replies;
CREATE POLICY "replies insert"
ON public.support_replies FOR INSERT
WITH CHECK (
  (from_admin AND public.can('support'))
  OR (
    NOT from_admin
    AND EXISTS (
      SELECT 1 FROM public.support_tickets st
       WHERE st.id = ticket_id AND st."user" = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "reports select" ON public.reports;
CREATE POLICY "reports select"
ON public.reports FOR SELECT
USING (public.can('reports'));

-- Announcements are managed via checked RPCs, with audit events on create/edit/delete.
CREATE OR REPLACE FUNCTION public.admin_update_announcement(
  p_id uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 3000 THEN
    RAISE EXCEPTION 'Announcement must contain 1 to 3000 characters';
  END IF;

  UPDATE public.announcements
     SET message = v_message
   WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Announcement not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_announcement(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  DELETE FROM public.announcements WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Announcement not found';
  END IF;
END;
$$;

-- Read-only, privacy-conscious admin summaries. No phone, address, email,
-- support text, task proof or financial transaction notes are returned.
CREATE OR REPLACE FUNCTION public.admin_get_referral_summary()
RETURNS TABLE (
  referrer_id uuid,
  username text,
  referral_code text,
  referred_count bigint,
  referral_bonus numeric,
  last_referral_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('referrals') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.referral_code,
    (SELECT count(*)::bigint FROM public.profiles r WHERE r.referred_by = p.id),
    COALESCE((
      SELECT sum(tx.amount)
        FROM public.transactions tx
       WHERE tx."user" = p.id AND tx.type = 'referral_bonus'
    ), 0::numeric),
    (SELECT max(r.created_at) FROM public.profiles r WHERE r.referred_by = p.id)
  FROM public.profiles p
  WHERE EXISTS (SELECT 1 FROM public.profiles r WHERE r.referred_by = p.id)
     OR EXISTS (
       SELECT 1 FROM public.transactions tx
        WHERE tx."user" = p.id AND tx.type = 'referral_bonus'
     )
  ORDER BY 4 DESC, 6 DESC NULLS LAST
  LIMIT 500;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_user_role_summary()
RETURNS TABLE (
  user_id uuid,
  tasks_posted bigint,
  submissions_made bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('users') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    (SELECT count(*)::bigint FROM public.tasks t WHERE t.poster = p.id),
    (SELECT count(*)::bigint FROM public.submissions s WHERE s.worker = p.id)
  FROM public.profiles p
  ORDER BY p.created_at DESC
  LIMIT 5000;
END;
$$;

-- Admin-managed categories are limited to the category IDs already supported
-- by the Worker and Advertiser interfaces.
CREATE OR REPLACE FUNCTION public.admin_update_task_categories(p_categories text[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := ARRAY[
    'youtube', 'facebook', 'telegram', 'website_visit',
    'app_install', 'social_media', 'other'
  ];
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('platform_settings') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_categories IS NULL OR cardinality(p_categories) < 1 OR cardinality(p_categories) > 7 THEN
    RAISE EXCEPTION 'Select between 1 and 7 categories';
  END IF;
  IF NOT ('other' = ANY(p_categories)) THEN
    RAISE EXCEPTION 'The Other category must remain enabled';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(p_categories) AS category(value)
     WHERE category.value <> ALL(v_allowed)
  ) THEN
    RAISE EXCEPTION 'Unsupported category';
  END IF;
  IF cardinality(p_categories) <> (
    SELECT count(DISTINCT value)::integer FROM unnest(p_categories) AS category(value)
  ) THEN
    RAISE EXCEPTION 'Duplicate categories are not allowed';
  END IF;

  INSERT INTO public.settings (key, value)
  VALUES ('task_categories', to_jsonb(p_categories)::text)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END;
$$;

-- Immutable, append-only audit table. Authenticated clients can only read it
-- when granted the audit_logs permission; writes happen through DB triggers.
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx
  ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_actor_id_idx
  ON public.admin_audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_entity_idx
  ON public.admin_audit_logs (entity_type, entity_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;
GRANT SELECT ON public.admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS "admin audit logs read" ON public.admin_audit_logs;
CREATE POLICY "admin audit logs read"
ON public.admin_audit_logs FOR SELECT
TO authenticated
USING (public.is_admin() OR public.can('audit_logs'));

CREATE OR REPLACE FUNCTION public.capture_admin_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_before jsonb;
  v_after jsonb;
  v_action text;
  v_entity_id text;
  v_metadata jsonb := '{}'::jsonb;
  v_owner uuid;
  v_key text;
BEGIN
  IF v_actor IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_before := to_jsonb(OLD);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_after := to_jsonb(NEW);
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'profiles' THEN
      v_entity_id := COALESCE(v_after->>'id', v_before->>'id');
      IF TG_OP = 'UPDATE'
         AND v_entity_id IS DISTINCT FROM v_actor::text
         AND (public.is_admin() OR public.can('users')) THEN
        IF v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
          v_action := 'profile.status_changed';
          v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
        ELSIF v_before->>'balance' IS DISTINCT FROM v_after->>'balance' THEN
          v_action := 'profile.balance_changed';
          v_metadata := jsonb_build_object('balance_changed', true);
        ELSIF v_before->'admin_permissions' IS DISTINCT FROM v_after->'admin_permissions' THEN
          v_action := 'profile.permissions_changed';
          v_metadata := jsonb_build_object('permissions_changed', true);
        ELSIF v_before->>'is_admin' IS DISTINCT FROM v_after->>'is_admin' THEN
          v_action := 'profile.admin_role_changed';
          v_metadata := jsonb_build_object('admin_role_changed', true);
        END IF;
      END IF;

    WHEN 'tasks' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('tasks')
         AND (v_after->>'poster')::uuid <> v_actor THEN
        v_action := 'task.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'submissions' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
        SELECT poster INTO v_owner
          FROM public.tasks
         WHERE id = (v_after->>'task_id')::uuid;
        IF v_owner IS DISTINCT FROM v_actor AND public.can('tasks') THEN
          v_action := 'submission.reviewed';
          v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
        END IF;
      END IF;

    WHEN 'withdrawals' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('withdrawals')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'withdrawal.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'add_fund_requests' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('add_fund')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'deposit.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'support_tickets' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('support')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'support.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'support_replies' THEN
      v_entity_id := v_after->>'ticket_id';
      IF TG_OP = 'INSERT'
         AND COALESCE((v_after->>'from_admin')::boolean, false)
         AND public.can('support') THEN
        v_action := 'support.reply_sent';
        v_metadata := jsonb_build_object('reply_created', true);
      END IF;

    WHEN 'announcements' THEN
      v_entity_id := COALESCE(v_after->>'id', v_before->>'id');
      IF public.can('announcements') THEN
        IF TG_OP = 'INSERT' THEN
          v_action := 'announcement.created';
        ELSIF TG_OP = 'UPDATE' AND v_before->>'message' IS DISTINCT FROM v_after->>'message' THEN
          v_action := 'announcement.edited';
        ELSIF TG_OP = 'DELETE' THEN
          v_action := 'announcement.deleted';
        END IF;
      END IF;

    WHEN 'settings' THEN
      v_key := COALESCE(v_after->>'key', v_before->>'key');
      v_entity_id := v_key;
      IF (
        public.is_admin()
        OR public.can('platform_settings')
        OR public.can('rules')
        OR public.can('add_fund')
        OR public.can('withdrawals')
      ) THEN
        IF v_key IN ('rules', 'task_categories', 'usdt_bdt_rate', 'bkash_number', 'nagad_number', 'bkash_enabled', 'nagad_enabled') THEN
          IF TG_OP = 'INSERT' THEN
            v_action := 'setting.created';
          ELSIF TG_OP = 'DELETE' THEN
            v_action := 'setting.deleted';
          ELSIF v_before->>'value' IS DISTINCT FROM v_after->>'value' THEN
            v_action := 'setting.updated';
          END IF;
          v_metadata := jsonb_build_object('key', v_key, 'value_changed', true);
        END IF;
      END IF;
  END CASE;

  IF v_action IS NOT NULL THEN
    INSERT INTO public.admin_audit_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, TG_TABLE_NAME, v_entity_id, v_metadata);
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_audit_profiles ON public.profiles;
CREATE TRIGGER admin_audit_profiles
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_tasks ON public.tasks;
CREATE TRIGGER admin_audit_tasks
AFTER UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_submissions ON public.submissions;
CREATE TRIGGER admin_audit_submissions
AFTER UPDATE ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_withdrawals ON public.withdrawals;
CREATE TRIGGER admin_audit_withdrawals
AFTER UPDATE ON public.withdrawals
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_add_funds ON public.add_fund_requests;
CREATE TRIGGER admin_audit_add_funds
AFTER UPDATE ON public.add_fund_requests
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_support_tickets ON public.support_tickets;
CREATE TRIGGER admin_audit_support_tickets
AFTER UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_support_replies ON public.support_replies;
CREATE TRIGGER admin_audit_support_replies
AFTER INSERT ON public.support_replies
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_announcements ON public.announcements;
CREATE TRIGGER admin_audit_announcements
AFTER INSERT OR UPDATE OR DELETE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_settings ON public.settings;
CREATE TRIGGER admin_audit_settings
AFTER INSERT OR UPDATE OR DELETE ON public.settings
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

GRANT EXECUTE ON FUNCTION public.admin_set_permissions(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_task_paused(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_submission(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_submission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_support_reply(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_support_set_ticket_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_announcement(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_announcement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_referral_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_user_role_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_task_categories(text[]) TO authenticated;

-- Initial category configuration. Existing user data and balances are untouched.
INSERT INTO public.settings (key, value)
VALUES ('task_categories', '["youtube","facebook","telegram","website_visit","app_install","social_media","other"]')
ON CONFLICT (key) DO NOTHING;


-- AL Workers Phase 12 — Security hardening
-- Apply AFTER migration-9-admin-control-center.sql.
-- Idempotent. Does not change balances, payment limits, fees, escrow, or ledger rows.

-- Private profile records are visible only to the owner and admins with user-management permission.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles select" ON public.profiles;
DROP POLICY IF EXISTS "profiles update" ON public.profiles;
DROP POLICY IF EXISTS "profiles select own or authorized admins" ON public.profiles;
DROP POLICY IF EXISTS "profiles update own or authorized admins" ON public.profiles;

CREATE POLICY "profiles select own or authorized admins"
ON public.profiles FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = id OR public.can('users'));

CREATE POLICY "profiles update own or authorized admins"
ON public.profiles FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = id OR public.can('users'))
WITH CHECK ((SELECT auth.uid()) = id OR public.can('users'));

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.profiles TO authenticated;

-- Public-facing surfaces need only a stable profile id and username.
-- This deliberately owner-privileged, security-barrier view exposes no PII,
-- balance, referral data, account state, contact details or admin fields.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT id, username
FROM public.profiles;

REVOKE ALL ON TABLE public.public_profiles FROM PUBLIC;
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated;

-- Announcement votes are private per user; public pages receive aggregate counts only.
ALTER TABLE public.announcement_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "votes select" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes insert" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes update" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes delete" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes select own" ON public.announcement_votes;

CREATE POLICY "votes select own"
ON public.announcement_votes FOR SELECT TO authenticated
USING ("user" = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.announcement_votes FROM anon, authenticated;
GRANT SELECT ON TABLE public.announcement_votes TO authenticated;

CREATE OR REPLACE FUNCTION public.get_announcement_vote_summary()
RETURNS TABLE (
  announcement_id uuid,
  upvotes bigint,
  downvotes bigint,
  my_vote integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    v.announcement_id,
    count(*) FILTER (WHERE v.vote = 1)::bigint AS upvotes,
    count(*) FILTER (WHERE v.vote = -1)::bigint AS downvotes,
    max(v.vote) FILTER (WHERE v."user" = (SELECT auth.uid()))::integer AS my_vote
  FROM public.announcement_votes AS v
  GROUP BY v.announcement_id;
$$;

CREATE OR REPLACE FUNCTION public.set_announcement_vote(
  p_announcement uuid,
  p_vote integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_announcement IS NULL THEN
    RAISE EXCEPTION 'Announcement is required';
  END IF;

  IF p_vote IS NULL THEN
    DELETE FROM public.announcement_votes
    WHERE announcement_id = p_announcement AND "user" = auth.uid();
    RETURN;
  END IF;

  IF p_vote NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Vote must be 1 or -1';
  END IF;

  INSERT INTO public.announcement_votes (announcement_id, "user", vote)
  VALUES (p_announcement, auth.uid(), p_vote)
  ON CONFLICT (announcement_id, "user")
  DO UPDATE SET vote = EXCLUDED.vote;
END;
$$;

REVOKE ALL ON FUNCTION public.get_announcement_vote_summary() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_announcement_vote(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_announcement_vote_summary() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_announcement_vote(uuid, integer) TO authenticated;

-- Referral history returns only the current user's referred usernames and dates.
CREATE OR REPLACE FUNCTION public.get_my_referrals()
RETURNS TABLE (username text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.username, p.created_at
  FROM public.profiles AS p
  WHERE auth.uid() IS NOT NULL
    AND p.referred_by = (SELECT auth.uid())
  ORDER BY p.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_referrals() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Phase 3 wallet/payment hardening is delivered as ordered, versioned migrations
-- after this base setup file:
-- 20261231104055_wallet_ledger_base.sql
-- 20261231104058_wallet_financial_rpcs.sql
-- 20261231104126_wallet_security_lockdown.sql
-- 20261231104202_wallet_financial_rpc_repair.sql
-- Run those migrations in timestamp order on a fresh installation. Never run
-- this complete setup file against a populated Production database.
