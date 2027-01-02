alter table public.contest_pools add column start_alert_sent_at timestamptz;
-- pools already activated before this feature are not announced
update public.contest_pools set start_alert_sent_at = now() where is_active or awarded_at is not null;

create function public.claim_contest_start_alert(p_id uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare p public.contest_pools;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Super admin only'; end if;
  update public.contest_pools set start_alert_sent_at = now()
   where id = p_id and is_active and start_alert_sent_at is null and awarded_at is null and ends_at > now()
   returning * into p;
  if p.id is null then return null; end if;
  return to_jsonb(p);
end $$;
revoke all on function public.claim_contest_start_alert(uuid) from public, anon;
grant execute on function public.claim_contest_start_alert(uuid) to authenticated;
