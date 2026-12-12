-- =============================================
-- AL WORKERS - Migration 2 (run in Supabase SQL Editor)
-- Safe to run multiple times (idempotent)
-- =============================================

-- New columns
alter table public.profiles add column if not exists status_reason text default '';
alter table public.profiles add column if not exists admin_permissions text[] not null default '{}';
alter table public.tasks add column if not exists links jsonb;
alter table public.tasks add column if not exists proof_screenshot_instruction text default '';
alter table public.tasks add column if not exists proof_text_instruction text default '';

-- Super admin bootstrap (idempotent)
update public.profiles set is_admin = true where email = 'mdleyon611@gmail.com';

-- Allow users to insert their own profile (auto-bootstrap fallback)
drop policy if exists "profiles insert self" on public.profiles;
create policy "profiles insert self" on public.profiles for insert with check (id = auth.uid());

-- Permission-aware admin helpers
create or replace function public.can(p_permission text) returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce(
    (select is_admin from profiles where id = auth.uid()), false
  ) or p_permission = any (
    coalesce((select admin_permissions from profiles where id = auth.uid()), '{}')
  )
$$;

-- Sub-admin aware RLS updates
drop policy if exists "withdrawals update" on public.withdrawals;
create policy "withdrawals update" on public.withdrawals for update using (public.can('withdrawals'));

drop policy if exists "funds update" on public.add_fund_requests;
create policy "funds update" on public.add_fund_requests for update using (public.can('add_fund'));

drop policy if exists "tickets update" on public.support_tickets;
create policy "tickets update" on public.support_tickets for update using (public.can('support') or "user" = auth.uid());

drop policy if exists "replies select" on public.support_replies;
create policy "replies select" on public.support_replies for select using (
  exists (select 1 from public.support_tickets st where st.id = ticket_id and st."user" = auth.uid())
  or public.can('support')
);
drop policy if exists "replies insert" on public.support_replies;
create policy "replies insert" on public.support_replies for insert with check (
  (from_admin and public.can('support'))
  or (not from_admin and exists (select 1 from public.support_tickets st where st.id = ticket_id and st."user" = auth.uid()))
);

drop policy if exists "announcements insert" on public.announcements;
create policy "announcements insert" on public.announcements for insert with check (public.can('announcements'));
drop policy if exists "announcements delete" on public.announcements;
create policy "announcements delete" on public.announcements for delete using (public.can('announcements'));

drop policy if exists "reports select" on public.reports;
create policy "reports select" on public.reports for select using (public.can('reports'));

drop policy if exists "settings write" on public.settings;
create policy "settings write" on public.settings for all using (public.can('rules')) with check (public.can('rules'));

drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles admin update" on public.profiles for update using (id = auth.uid() or public.can('users'));

-- Updated post_task with multiple links + proof instructions
create or replace function public.post_task(
  p_title text, p_details text, p_links jsonb, p_price numeric, p_workers int,
  p_proof_screenshot boolean, p_proof_text boolean,
  p_proof_screenshot_instruction text, p_proof_text_instruction text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_total numeric; v_fee numeric; v_balance numeric; v_status text;
  v_first text;
begin
  select balance, status into v_balance, v_status from profiles where id = auth.uid();
  if v_balance is null then raise exception 'Profile not found'; end if;
  if v_status <> 'active' then raise exception 'Your account is restricted'; end if;
  v_total := p_price * p_workers;
  v_fee := round(v_total * 0.2, 6);
  if v_balance < v_total + v_fee then raise exception 'Insufficient balance'; end if;
  v_first := coalesce((p_links -> 0 ->> 'url'), '');
  insert into tasks (poster, title, details, link, links, price, workers, fee, escrow, proof_screenshot, proof_text, proof_screenshot_instruction, proof_text_instruction)
  values (auth.uid(), p_title, p_details, v_first, p_links, p_price, p_workers, v_fee, v_total + v_fee, p_proof_screenshot, p_proof_text, p_proof_screenshot_instruction, p_proof_text_instruction)
  returning id into v_id;
  update profiles set balance = balance - (v_total + v_fee) where id = auth.uid();
  insert into transactions ("user", type, amount, note) values (auth.uid(), 'task_post', -(v_total + v_fee), p_title);
  insert into transactions ("user", type, amount, note) values (null, 'site_fee', v_fee, 'Admin fee: ' || p_title);
  return v_id;
end $$;
