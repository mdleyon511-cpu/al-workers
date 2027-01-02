insert into public.settings(key,value) values ('referral_deposit_cap','5') on conflict (key) do nothing;

create unique index referral_earnings_one_deposit_per_user on public.referral_earnings (referred_user_id) where source_type = 'deposit';
create unique index transactions_one_welcome_bonus on public.transactions ("user") where type = 'welcome_bonus';

do $m$
declare d text;
begin
  -- welcome bonus: only accounts created from now on, after 5 approved tasks
  execute format($f$
  create function public.grant_welcome_bonus(p_user uuid) returns boolean
  language plpgsql security definer set search_path to '' as $fn$
  declare p public.profiles; v_count int; v_bypass text;
  begin
    select * into p from public.profiles where id = p_user for update;
    if not found or p.created_at < %L::timestamptz then return false; end if;
    if exists (select 1 from public.transactions where "user" = p_user and type = 'welcome_bonus') then return false; end if;
    if not exists (select 1 from public.device_bonus_claims where claimed_by = p_user) then return false; end if;
    -- tasks posted by yourself or by an account on your device do not count
    select count(distinct s.task_id) into v_count
      from public.submissions s
      join public.tasks t on t.id = s.task_id
      join public.profiles o on o.id = t.poster
     where s.worker = p_user and s.status = 'approved' and t.poster <> p_user
       and not exists (select 1 from public.device_bonus_claims c
                        where c.claimed_by = p_user and c.device_id = o.device_id);
    if v_count < 5 then return false; end if;
    v_bypass := coalesce(current_setting('app.bypass_profile_protect', true), '');
    perform set_config('app.bypass_profile_protect','true',true);
    update public.profiles set balance = balance + 0.2 where id = p_user;
    perform set_config('app.bypass_profile_protect', v_bypass, true);
    insert into public.transactions("user",type,amount,note) values (p_user,'welcome_bonus',0.2,'Welcome bonus: 5 approved tasks');
    return true;
  end $fn$ $f$, now());

  -- deposit commission: first verified deposit only, capped; stronger same-device check
  d := pg_get_functiondef('public.credit_referral_commission(text,uuid,uuid,numeric,text)'::regprocedure);
  d := replace(d, 'select value into v_raw from public.settings where key = ''referral_'' || p_source_type || ''_percent'';',
$x$if exists (select 1 from public.device_bonus_claims c join public.profiles p on p.id = p_user
             where c.claimed_by = v_ref and c.device_id = p.device_id) then return; end if;
  if p_source_type = 'deposit' and (
       exists (select 1 from public.add_fund_requests where "user" = p_user and status = 'verified' and id <> p_source_id)
       or exists (select 1 from public.referral_earnings where referred_user_id = p_user and source_type = 'deposit')
     ) then return; end if;
  select value into v_raw from public.settings where key = 'referral_' || p_source_type || '_percent';$x$);
  d := replace(d, 'if v_amount <= 0 then return; end if;',
$x$if p_source_type = 'deposit' then
    select value into v_raw from public.settings where key = 'referral_deposit_cap';
    v_amount := least(v_amount, case when v_raw ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then v_raw::numeric else 5 end);
  end if;
  if v_amount <= 0 then return; end if;$x$);
  if d not like '%referral_deposit_cap%' or d not like '%c.claimed_by = v_ref%' then raise exception 'commission patch failed'; end if;
  execute d;

  d := pg_get_functiondef('public.claim_signup_bonus_for_device(text)'::regprocedure);
  d := regexp_replace(d, 'IF NOT v_bonus_already_claimed AND v_claimed THEN.*?RETURN true;\s*END IF;', '');
  d := regexp_replace(d, 'RETURN false;\s*END;', 'RETURN public.grant_welcome_bonus(auth.uid());' || chr(10) || 'END;');
  if d like '%balance + 0.2%' or d not like '%grant_welcome_bonus%' then raise exception 'claim patch failed'; end if;
  execute d;

  -- users must not be able to rewrite the fields the anti-abuse checks rely on
  d := pg_get_functiondef('public.protect_profile()'::regprocedure);
  d := replace(d, 'NEW.referred_by := OLD.referred_by;', 'NEW.referred_by := OLD.referred_by;
    NEW.device_id := OLD.device_id;
    NEW.signup_bonus_claimed := OLD.signup_bonus_claimed;
    NEW.created_at := OLD.created_at;');
  if d not like '%NEW.device_id := OLD.device_id%' then raise exception 'protect patch failed'; end if;
  execute d;
end $m$;

revoke all on function public.grant_welcome_bonus(uuid) from public, anon, authenticated;

create function public.welcome_bonus_on_approval() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform public.grant_welcome_bonus(new.worker);
  return new;
end $$;
revoke all on function public.welcome_bonus_on_approval() from public, anon, authenticated;
create trigger submissions_welcome_bonus after update of status on public.submissions
for each row when (old.status is distinct from new.status and new.status = 'approved')
execute function public.welcome_bonus_on_approval();
