-- =====================================================================
-- AL WORKERS - MIGRATION 5: proof uploads + balance bypass fix
-- Run AFTER master-fix.sql. Idempotent: safe to run multiple times.
-- =====================================================================

-- =====================================================
-- 1) protect_profile: allow RPCs to bypass via app.bypass_profile_protect
-- =====================================================
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- SECURITY DEFINER RPCs set this flag right before legitimate balance updates
  if coalesce(current_setting('app.bypass_profile_protect', true), '') = 'true' then
    return new;
  end if;
  if not public.is_admin() then
    new.balance := old.balance;
    new.is_admin := old.is_admin;
    new.referral_code := old.referral_code;
    new.referred_by := old.referred_by;
    if not public.can('users') then
      new.status := old.status;
      new.status_reason := old.status_reason;
    end if;
  end if;
  return new;
end $$;

-- =====================================================
-- 2) RPCs updated: bypass flag + slot logic (pending+approved fill slots;
--    rejected frees the slot)
-- =====================================================

-- Post a task: deduct balance atomically (10% admin fee)
create or replace function public.post_task(
  p_title text, p_details text, p_links jsonb, p_price numeric, p_workers int,
  p_proof_screenshot boolean, p_proof_text boolean,
  p_proof_screenshot_instruction text, p_proof_text_instruction text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_total numeric; v_fee numeric; v_balance numeric; v_status text; v_first text;
begin
  select balance, status into v_balance, v_status from profiles where id = auth.uid();
  if v_balance is null then raise exception 'Profile not found'; end if;
  if v_status <> 'active' then raise exception 'Your account is restricted'; end if;
  v_total := p_price * p_workers;
  v_fee := round(v_total * 0.1, 6);  -- 10% admin fee
  if v_balance < v_total + v_fee then raise exception 'Insufficient balance'; end if;
  v_first := coalesce((p_links -> 0 ->> 'url'), '');
  insert into tasks (poster, title, details, link, links, price, workers, fee, escrow,
                     proof_screenshot, proof_text, proof_screenshot_instruction, proof_text_instruction)
  values (auth.uid(), p_title, p_details, v_first, p_links, p_price, p_workers, v_fee, v_total + v_fee,
          p_proof_screenshot, p_proof_text, p_proof_screenshot_instruction, p_proof_text_instruction)
  returning id into v_id;
  perform set_config('app.bypass_profile_protect', 'true', true);
  update profiles set balance = balance - (v_total + v_fee) where id = auth.uid();
  insert into transactions ("user", type, amount, note) values (auth.uid(), 'task_post', -(v_total + v_fee), p_title);
  insert into transactions ("user", type, amount, note) values (null, 'site_fee', v_fee, 'Admin fee: ' || p_title);
  return v_id;
end $$;

-- Submit a task: pending submission occupies a slot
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
  update tasks set filled = filled + 1 where id = p_task;
  if t.filled + 1 >= t.workers then update tasks set status = 'closed' where id = p_task; end if;
  return v_id;
end $$;

-- Approve: pays worker the FULL price; slot stays used (already counted at submit)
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
  perform set_config('app.bypass_profile_protect', 'true', true);
  update profiles set balance = balance + t.price where id = s.worker;
  insert into transactions ("user", type, amount, note) values (s.worker, 'task_earning', t.price, t.title);
end $$;

-- Reject: does NOT pay; safely frees the slot and reopens the task if space
create or replace function public.reject_submission(p_submission uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare t record; s record;
begin
  select * into s from submissions where id = p_submission;
  if s is null then raise exception 'Submission not found'; end if;
  select * into t from tasks where id = s.task_id;
  if t.poster <> auth.uid() and not public.is_admin() then raise exception 'Not allowed'; end if;
  if s.status <> 'on_review' then raise exception 'Already processed'; end if;
  update submissions set status = 'rejected', reject_reason = coalesce(p_reason, '') where id = p_submission;
  update tasks set filled = greatest(filled - 1, 0) where id = t.id;
  update tasks set status = 'active' where id = t.id and status = 'closed' and filled < workers;
end $$;

-- Withdraw request: atomic deduction
create or replace function public.request_withdrawal(p_amount numeric, p_address text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_balance numeric; v_status text;
begin
  if p_amount < 2 then raise exception 'Minimum withdraw is 2 USDT'; end if;
  select balance, status into v_balance, v_status from profiles where id = auth.uid();
  if v_status <> 'active' then raise exception 'Your account is restricted'; end if;
  if v_balance < p_amount then raise exception 'Insufficient balance'; end if;
  perform set_config('app.bypass_profile_protect', 'true', true);
  update profiles set balance = balance - p_amount where id = auth.uid();
  insert into withdrawals ("user", amount, address) values (auth.uid(), p_amount, p_address)
  returning id into v_id;
  insert into transactions ("user", type, amount, note) values (auth.uid(), 'withdraw', -p_amount, p_address);
  return v_id;
end $$;

-- Signup bootstrap: welcome + referral bonus must bypass the trigger too
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ref_code text;
  referrer_id uuid;
begin
  perform set_config('app.bypass_profile_protect', 'true', true);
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

-- Admin: verify add fund (atomic balance + transaction)
create or replace function public.admin_verify_add_fund(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  if not public.can('add_fund') then raise exception 'Not allowed'; end if;
  select * into f from add_fund_requests where id = p_id;
  if f is null then raise exception 'Request not found'; end if;
  if f.status <> 'pending' then raise exception 'Already processed'; end if;
  update add_fund_requests set status = 'verified' where id = p_id;
  perform set_config('app.bypass_profile_protect', 'true', true);
  update profiles set balance = balance + f.amount where id = f."user";
  insert into transactions ("user", type, amount, note) values (f."user", 'add_fund', f.amount, f.tx_hash);
end $$;

-- Admin: reject withdrawal (refund + log)
create or replace function public.admin_reject_withdrawal(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  if not public.can('withdrawals') then raise exception 'Not allowed'; end if;
  select * into w from withdrawals where id = p_id;
  if w is null then raise exception 'Request not found'; end if;
  if w.status <> 'pending' then raise exception 'Already processed'; end if;
  update withdrawals set status = 'rejected', reason = p_reason where id = p_id;
  perform set_config('app.bypass_profile_protect', 'true', true);
  update profiles set balance = balance + w.amount where id = w."user";
  insert into transactions ("user", type, amount, note) values (w."user", 'withdraw_refund', w.amount, p_reason);
end $$;

-- Admin: adjust balance
create or replace function public.admin_adjust_balance(p_user uuid, p_amount numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_balance numeric;
begin
  if not public.is_admin() then raise exception 'Only the super admin can adjust balances'; end if;
  if p_amount = 0 then raise exception 'Amount cannot be zero'; end if;
  select balance into v_balance from profiles where id = p_user;
  if v_balance is null then raise exception 'User not found'; end if;
  if v_balance + p_amount < 0 then raise exception 'Balance cannot go negative'; end if;
  perform set_config('app.bypass_profile_protect', 'true', true);
  update profiles set balance = balance + p_amount where id = p_user;
  insert into transactions ("user", type, amount, note) values (p_user, 'admin_adjust', p_amount, 'Admin: ' || p_note);
end $$;

-- =====================================================
-- 3) STORAGE: private, owner-scoped screenshot proofs
-- =====================================================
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
  and name ~* '\.(png|jpe?g|webp|gif)$'
  and lower(coalesce(metadata->>'mimetype', '')) in (
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif'
  )
);

-- Deliberately no DELETE or UPDATE policy: proof objects cannot be replaced or removed by clients.

-- =====================================================
-- 4) GRANTS
-- =====================================================
grant execute on function public.post_task(text, text, jsonb, numeric, int, boolean, boolean, text, text) to authenticated;
grant execute on function public.submit_task(uuid, text, text) to authenticated;
grant execute on function public.approve_submission(uuid) to authenticated;
grant execute on function public.reject_submission(uuid, text) to authenticated;
grant execute on function public.request_withdrawal(numeric, text) to authenticated;
grant execute on function public.admin_verify_add_fund(uuid) to authenticated;
grant execute on function public.admin_reject_withdrawal(uuid, text) to authenticated;
grant execute on function public.admin_adjust_balance(uuid, numeric, text) to authenticated;

-- =====================================================
-- 5) SAFE BALANCE SYNC (both directions, ledger authoritative)
--    Fixes past discrepancies from the trigger bug (task posts and
--    add funds recorded in transactions but not applied to balance).
--    Preview first:
--    select p.username, p.balance,
--           coalesce((select sum(t.amount) from transactions t where t."user" = p.id), 0) as ledger
--    from profiles p;
-- =====================================================
do $$
begin
  perform set_config('app.bypass_profile_protect', 'true', true);
  update public.profiles p
  set balance = ledger.total
  from (
    select t."user" as uid, sum(t.amount) as total
    from transactions t
    where t."user" is not null
    group by t."user"
  ) ledger
  where p.id = ledger.uid
    and abs(p.balance - ledger.total) > 0.009;
end $$;

-- =====================================================================
-- DONE. Refresh the website.
-- =====================================================================
