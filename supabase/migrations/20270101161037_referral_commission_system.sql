create table public.referral_earnings (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id),
  referred_user_id uuid not null references public.profiles(id),
  source_type text not null check (source_type in ('task','deposit')),
  source_id uuid not null,
  source_label text not null default '',
  source_amount numeric(30,6) not null check (source_amount > 0),
  rate_percent numeric(6,3) not null check (rate_percent > 0 and rate_percent <= 100),
  amount numeric(30,6) not null check (amount > 0),
  status text not null default 'credited' check (status = 'credited'),
  created_at timestamptz not null default now(),
  unique (source_type, source_id),
  check (referrer_id <> referred_user_id)
);
create index referral_earnings_referrer_idx on public.referral_earnings (referrer_id, created_at desc);
alter table public.referral_earnings enable row level security;
revoke all on public.referral_earnings from anon, authenticated;
grant select on public.referral_earnings to authenticated;
create policy referral_earnings_select_own on public.referral_earnings for select to authenticated using (referrer_id = (select auth.uid()));

insert into public.settings(key,value) values ('referral_task_percent','3'),('referral_deposit_percent','5') on conflict (key) do nothing;

create function public.credit_referral_commission(p_source_type text, p_source_id uuid, p_user uuid, p_base numeric, p_label text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_ref uuid; v_device text; v_raw text; v_rate numeric; v_amount numeric(30,6); v_id uuid; v_bypass text;
begin
  select referred_by, device_id into v_ref, v_device from public.profiles where id = p_user;
  if v_ref is null or v_ref = p_user or p_base is null or p_base <= 0 then return; end if;
  if coalesce(v_device,'') <> '' and exists (select 1 from public.profiles where id = v_ref and device_id = v_device) then return; end if;

  select value into v_raw from public.settings where key = 'referral_' || p_source_type || '_percent';
  if v_raw ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then v_rate := v_raw::numeric;
  else v_rate := case p_source_type when 'task' then 3 else 5 end;
  end if;
  if v_rate <= 0 or v_rate > 100 then return; end if;
  v_amount := round(p_base * v_rate / 100, 6);
  if v_amount <= 0 then return; end if;

  insert into public.referral_earnings(referrer_id,referred_user_id,source_type,source_id,source_label,source_amount,rate_percent,amount)
  values (v_ref,p_user,p_source_type,p_source_id,coalesce(p_label,''),p_base,v_rate,v_amount)
  on conflict (source_type,source_id) do nothing
  returning id into v_id;
  if v_id is null then return; end if;

  v_bypass := coalesce(current_setting('app.bypass_profile_protect', true), '');
  perform set_config('app.bypass_profile_protect','true',true);
  update public.profiles set balance = balance + v_amount where id = v_ref;
  perform set_config('app.bypass_profile_protect', v_bypass, true);

  insert into public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id)
  values (v_ref,'referral_bonus',v_amount,
    case p_source_type when 'task' then 'Referral commission: approved task' else 'Referral commission: deposit' end,
    v_id,'referral_' || p_source_type, p_source_id);
end $$;
revoke all on function public.credit_referral_commission(text,uuid,uuid,numeric,text) from public, anon, authenticated;

create function public.referral_on_submission_approved() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_price numeric; v_title text;
begin
  select price, title into v_price, v_title from public.tasks where id = new.task_id;
  perform public.credit_referral_commission('task', new.id, new.worker, v_price, v_title);
  return new;
end $$;
revoke all on function public.referral_on_submission_approved() from public, anon, authenticated;
create trigger submissions_referral_commission after update of status on public.submissions
for each row when (old.status is distinct from new.status and new.status = 'approved')
execute function public.referral_on_submission_approved();

create function public.referral_on_deposit_verified() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform public.credit_referral_commission('deposit', new.id, new."user", new.amount, 'Add Fund');
  return new;
end $$;
revoke all on function public.referral_on_deposit_verified() from public, anon, authenticated;
create trigger add_fund_referral_commission after update of status on public.add_fund_requests
for each row when (old.status is distinct from new.status and new.status = 'verified')
execute function public.referral_on_deposit_verified();

create function public.get_my_referral_earnings()
returns table(id uuid, source_type text, source_label text, masked_user text, source_amount numeric, rate_percent numeric, amount numeric, status text, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select e.id, e.source_type, e.source_label, left(p.username,2) || '***', e.source_amount, e.rate_percent, e.amount, e.status, e.created_at
  from public.referral_earnings e join public.profiles p on p.id = e.referred_user_id
  where e.referrer_id = auth.uid()
  order by e.created_at desc
$$;
revoke all on function public.get_my_referral_earnings() from public, anon;
grant execute on function public.get_my_referral_earnings() to authenticated;

create or replace function public.notify_referral_bonus() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.type = 'referral_bonus' and new."user" is not null then
    perform public.create_user_notification(new."user", 'Referral commission earned',
      'You received ' || trim_scale(new.amount)::text || ' USDT referral commission.', '/referral');
  end if;
  return new;
end $$;

-- remove the fixed 0.1 referrer reward; the new user's welcome bonus is unchanged
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.claim_signup_bonus_for_device(text)'::regprocedure);
  n := regexp_replace(d, '\s*IF v_referrer_id IS NOT NULL AND v_referrer_id <> auth\.uid\(\) THEN.*?''Referral bonus''\);\s*END IF;', '');
  if n = d or n ilike '%referral_bonus%' then raise exception 'signup referral block not removed'; end if;
  execute n;
end $$;
