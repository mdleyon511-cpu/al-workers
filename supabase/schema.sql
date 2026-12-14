-- =============================================
-- AL WORKERS - Supabase Database Schema
-- Run this whole file in Supabase SQL Editor
-- =============================================

create extension if not exists pgcrypto;

-- ---------- PROFILES ----------
create table public.profiles (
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
  status text not null default 'active' check (status in ('active','restricted','suspended')),
  created_at timestamptz not null default now()
);

-- ---------- TASKS ----------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  poster uuid not null references public.profiles(id),
  title text not null,
  details text not null,
  link text not null,
  price numeric not null check (price > 0),
  workers int not null check (workers >= 1),
  filled int not null default 0,
  fee numeric not null default 0,
  escrow numeric not null default 0,
  proof_screenshot boolean not null default false,
  proof_text boolean not null default false,
  status text not null default 'active' check (status in ('active','closed')),
  created_at timestamptz not null default now()
);

-- ---------- SUBMISSIONS ----------
create table public.submissions (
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

-- ---------- WITHDRAWALS ----------
create table public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  "user" uuid not null references public.profiles(id),
  amount numeric not null,
  address text not null,
  status text not null default 'pending' check (status in ('pending','complete','rejected')),
  reason text default '',
  created_at timestamptz not null default now()
);

-- ---------- ADD FUND REQUESTS ----------
create table public.add_fund_requests (
  id uuid primary key default gen_random_uuid(),
  "user" uuid not null references public.profiles(id),
  amount numeric not null,
  sender_address text default '',
  tx_hash text not null,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  created_at timestamptz not null default now()
);

-- ---------- TRANSACTIONS ----------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  "user" uuid references public.profiles(id),
  type text not null,
  amount numeric not null,
  note text default '',
  created_at timestamptz not null default now()
);

-- ---------- SUPPORT TICKETS ----------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text not null unique,
  "user" uuid not null references public.profiles(id),
  subject text not null,
  details text not null,
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now()
);

create table public.support_replies (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  from_admin boolean not null default false,
  message text not null,
  created_at timestamptz not null default now()
);

-- ---------- ANNOUNCEMENTS ----------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  created_at timestamptz not null default now()
);

create table public.announcement_votes (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  "user" uuid not null references public.profiles(id),
  vote int not null check (vote in (1,-1)),
  unique (announcement_id, "user")
);

-- ---------- REPORTS ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.profiles(id),
  reported uuid not null references public.profiles(id),
  task_id uuid references public.tasks(id),
  reason text not null,
  created_at timestamptz not null default now()
);

-- ---------- SETTINGS (Guide & Rules) ----------
create table public.settings (
  key text primary key,
  value text not null default ''
);

insert into public.settings (key, value)
values ('rules', '১. ভুল প্রমাণ দিলে রিপোর্ট হবে।\n২. ৩টি রিপোর্টে অ্যাডমিন অ্যাকশন নেবে।\n৩. নিয়ম ভাঙলে অ্যাকাউন্ট Restrict/Suspend হবে।\n৪. মিনিমাম উইথড্র ২ USDT।')
on conflict do nothing;

-- =============================================
-- FUNCTIONS
-- =============================================

create function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

-- Auto-create profile on signup + welcome bonus + referral bonus
create function public.handle_new_user() returns trigger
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
  if new.email = 'mdleyon611@gmail.com' then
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

-- Protect direct edits of balance/admin/status by normal users
create function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    new.balance := old.balance;
    new.is_admin := old.is_admin;
    new.status := old.status;
    new.referral_code := old.referral_code;
    new.referred_by := old.referred_by;
  end if;
  return new;
end $$;

create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profile();

-- Post a task (escrow + 10% admin fee)
create function public.post_task(p_title text, p_details text, p_link text, p_price numeric, p_workers int, p_proof_screenshot boolean, p_proof_text boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_total numeric; v_fee numeric; v_balance numeric; v_status text;
begin
  select balance, status into v_balance, v_status from profiles where id = auth.uid();
  if v_balance is null then raise exception 'Profile not found'; end if;
  if v_status <> 'active' then raise exception 'Your account is restricted'; end if;
  v_total := p_price * p_workers;
  v_fee := round(v_total * 0.1, 6);
  if v_balance < v_total + v_fee then raise exception 'Insufficient balance'; end if;
  insert into tasks (poster, title, details, link, price, workers, fee, escrow, proof_screenshot, proof_text)
  values (auth.uid(), p_title, p_details, p_link, p_price, p_workers, v_fee, v_total + v_fee, p_proof_screenshot, p_proof_text)
  returning id into v_id;
  update profiles set balance = balance - (v_total + v_fee) where id = auth.uid();
  insert into transactions ("user", type, amount, note) values (auth.uid(), 'task_post', -(v_total + v_fee), p_title);
  insert into transactions ("user", type, amount, note) values (null, 'site_fee', v_fee, 'Admin fee: ' || p_title);
  return v_id;
end $$;

-- Submit a task (with proof)
create function public.submit_task(p_task uuid, p_screenshot text, p_text text)
returns uuid language plpgsql security definer set search_path = public as $$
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

-- Approve a submission (poster or admin) - worker gets full price
create function public.approve_submission(p_submission uuid) returns void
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

-- Reject a submission with reason (slot is NOT returned)
create function public.reject_submission(p_submission uuid, p_reason text) returns void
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

-- Withdraw request (min 2 USDT)
create function public.request_withdrawal(p_amount numeric, p_address text) returns uuid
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

-- Report a worker (poster reports bad work)
create function public.report_user(p_reported uuid, p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  insert into reports (reporter, reported, task_id, reason) values (auth.uid(), p_reported, p_task, p_reason);
  select count(*) into v_count from reports where reported = p_reported;
  -- 3+ reports are visible to admin in the Admin panel
  return;
end $$;

-- =============================================
-- ROW LEVEL SECURITY
-- =============================================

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
create policy "profiles select" on public.profiles for select using (true);
create policy "profiles update" on public.profiles for update using (id = auth.uid() or public.is_admin());

-- tasks
create policy "tasks select" on public.tasks for select using (true);
create policy "tasks insert" on public.tasks for insert with check (poster = auth.uid());
create policy "tasks update" on public.tasks for update using (poster = auth.uid() or public.is_admin());
create policy "tasks delete" on public.tasks for delete using (poster = auth.uid() or public.is_admin());

-- submissions
create policy "submissions select" on public.submissions for select using (
  worker = auth.uid()
  or exists (select 1 from public.tasks t where t.id = task_id and t.poster = auth.uid())
  or public.is_admin()
);
create policy "submissions insert" on public.submissions for insert with check (worker = auth.uid());
create policy "submissions update" on public.submissions for update using (
  exists (select 1 from public.tasks t where t.id = task_id and t.poster = auth.uid())
  or public.is_admin()
);

-- withdrawals
create policy "withdrawals select" on public.withdrawals for select using ("user" = auth.uid() or public.is_admin());
create policy "withdrawals insert" on public.withdrawals for insert with check ("user" = auth.uid());
create policy "withdrawals update" on public.withdrawals for update using (public.is_admin());

-- add fund requests
create policy "funds select" on public.add_fund_requests for select using ("user" = auth.uid() or public.is_admin());
create policy "funds insert" on public.add_fund_requests for insert with check ("user" = auth.uid());
create policy "funds update" on public.add_fund_requests for update using (public.is_admin());

-- transactions
create policy "transactions select" on public.transactions for select using ("user" = auth.uid() or "user" is null and public.is_admin() or public.is_admin());

-- support tickets
create policy "tickets select" on public.support_tickets for select using ("user" = auth.uid() or public.is_admin());
create policy "tickets insert" on public.support_tickets for insert with check ("user" = auth.uid());
create policy "tickets update" on public.support_tickets for update using (public.is_admin() or "user" = auth.uid());

-- support replies
create policy "replies select" on public.support_replies for select using (
  from_admin and public.is_admin()
  or exists (select 1 from public.support_tickets st where st.id = ticket_id and st."user" = auth.uid())
  or public.is_admin()
);
create policy "replies insert" on public.support_replies for insert with check (
  (from_admin and public.is_admin())
  or (not from_admin and exists (select 1 from public.support_tickets st where st.id = ticket_id and st."user" = auth.uid()))
);

-- announcements
create policy "announcements select" on public.announcements for select using (true);
create policy "announcements insert" on public.announcements for insert with check (public.is_admin());
create policy "announcements delete" on public.announcements for delete using (public.is_admin());

-- votes
create policy "votes select" on public.announcement_votes for select using (true);
create policy "votes insert" on public.announcement_votes for insert with check ("user" = auth.uid());
create policy "votes delete" on public.announcement_votes for delete using ("user" = auth.uid());

-- reports
create policy "reports select" on public.reports for select using (public.is_admin());
create policy "reports insert" on public.reports for insert with check (reporter = auth.uid());

-- settings
create policy "settings select" on public.settings for select using (true);
create policy "settings write" on public.settings for all using (public.is_admin()) with check (public.is_admin());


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
