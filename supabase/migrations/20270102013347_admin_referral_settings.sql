create function public.admin_set_referral_settings(p_task numeric, p_deposit numeric, p_cap numeric)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then raise exception 'Super admin only'; end if;
  if p_task is null or p_deposit is null or p_cap is null
     or not (p_task between 0 and 20 and p_deposit between 0 and 20 and p_cap between 0 and 100) then
    raise exception 'Allowed: rates 0-20 percent, cap 0-100 USDT';
  end if;
  insert into public.settings(key,value) values
    ('referral_task_percent',p_task::text),('referral_deposit_percent',p_deposit::text),('referral_deposit_cap',p_cap::text)
  on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.admin_set_referral_settings(numeric,numeric,numeric) from public, anon;
grant execute on function public.admin_set_referral_settings(numeric,numeric,numeric) to authenticated;
