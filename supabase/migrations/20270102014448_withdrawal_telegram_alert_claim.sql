create table public.withdrawal_telegram_alerts (
  withdrawal_id uuid primary key references public.withdrawals(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.withdrawal_telegram_alerts enable row level security;
revoke all on public.withdrawal_telegram_alerts from anon, authenticated;

-- returns a row only the first time, and only for a completed withdrawal
create function public.claim_withdrawal_alert(p_id uuid)
returns table(username text, amount numeric, payment_method text, payment_reference text)
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null or not coalesce(public.can('withdrawals'), false) then raise exception 'Not allowed'; end if;
  insert into public.withdrawal_telegram_alerts(withdrawal_id)
    select w.id from public.withdrawals w where w.id = p_id and w.status = 'complete'
    on conflict do nothing;
  if not found then return; end if;
  return query select p.username, w.amount, w.payment_method, w.payment_reference
    from public.withdrawals w join public.profiles p on p.id = w."user" where w.id = p_id;
end $$;
revoke all on function public.claim_withdrawal_alert(uuid) from public, anon;
grant execute on function public.claim_withdrawal_alert(uuid) to authenticated;
