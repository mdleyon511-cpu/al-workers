create table public.deposit_telegram_alerts (
  deposit_id uuid primary key references public.add_fund_requests(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.deposit_telegram_alerts enable row level security;
revoke all on public.deposit_telegram_alerts from anon, authenticated;

create function public.claim_deposit_alert(p_id uuid)
returns table(username text, amount numeric, payment_method text, payment_reference text)
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null or not coalesce(public.can('add_fund'), false) then raise exception 'Not allowed'; end if;
  insert into public.deposit_telegram_alerts(deposit_id)
    select d.id from public.add_fund_requests d where d.id = p_id and d.status = 'verified'
    on conflict do nothing;
  if not found then return; end if;
  return query select p.username, d.amount, d.payment_method, d.tx_hash
    from public.add_fund_requests d join public.profiles p on p.id = d."user" where d.id = p_id;
end $$;
revoke all on function public.claim_deposit_alert(uuid) from public, anon;
grant execute on function public.claim_deposit_alert(uuid) to authenticated;

-- deposits verified before this feature must never be announced
insert into public.deposit_telegram_alerts(deposit_id) select id from public.add_fund_requests where status = 'verified';
