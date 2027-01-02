alter table public.submissions add column approved_at timestamptz;
create function public.set_submission_approved_at() returns trigger language plpgsql set search_path to '' as $$
begin
  if tg_op = 'INSERT' then new.approved_at := null;
  elsif new.status = 'approved' and old.status is distinct from 'approved' then new.approved_at := now();
  else new.approved_at := old.approved_at;
  end if;
  return new;
end $$;
create trigger submissions_approved_at before insert or update on public.submissions for each row execute function public.set_submission_approved_at();

create table public.contest_pools (
  id uuid primary key default gen_random_uuid(),
  pool_type text not null check (pool_type in ('workers','depositors','referrers')),
  title text not null check (length(title) between 3 and 80),
  description text not null default '' check (length(description) <= 300),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  prizes numeric(12,2)[] not null check (array_length(prizes,1) = 3 and 0 <= all(prizes) and 1000 >= all(prizes)),
  labels text[] not null default '{"","",""}' check (array_length(labels,1) = 3),
  is_active boolean not null default false,
  awarded_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.contest_awards (
  pool_id uuid not null references public.contest_pools(id),
  rank int not null check (rank between 1 and 3),
  user_id uuid not null references public.profiles(id),
  amount numeric(12,2) not null,
  label text not null default '',
  score numeric not null,
  primary key (pool_id, rank),
  unique (pool_id, user_id)
);
alter table public.contest_pools enable row level security;
alter table public.contest_awards enable row level security;
revoke all on public.contest_pools, public.contest_awards from anon, authenticated;
insert into public.settings(key,value) values ('show_leaderboard','false') on conflict (key) do nothing;

create function public.contest_standings(p_id uuid)
returns table(rank int, user_id uuid, masked text, score numeric, tiebreak numeric)
language sql stable security definer set search_path to '' as $$
  with p as (select * from public.contest_pools where id = p_id),
  raw as (
    select s.worker as uid, count(*)::numeric as score, sum(t.price)::numeric as tb, max(coalesce(s.approved_at, s.created_at)) as reached
      from p join public.submissions s on s.status = 'approved'
        and coalesce(s.approved_at, s.created_at) >= p.starts_at and coalesce(s.approved_at, s.created_at) < p.ends_at
      join public.tasks t on t.id = s.task_id
      join public.profiles o on o.id = t.poster
      join public.profiles w on w.id = s.worker
     where p.pool_type = 'workers' and t.poster <> s.worker and (w.device_id is null or w.device_id = '' or w.device_id is distinct from o.device_id)
     group by s.worker
    union all
    select d."user", sum(d.amount)::numeric, count(*)::numeric, max(d.reviewed_at)
      from p join public.add_fund_requests d on d.status = 'verified' and d.reviewed_at >= p.starts_at and d.reviewed_at < p.ends_at
     where p.pool_type = 'depositors'
     group by d."user"
    union all
    -- a referral counts once, in the round of the friend's first approved task; one per device
    select r.referred_by, count(distinct coalesce(nullif(r.device_id,''), r.id::text))::numeric, 0, max(f.first_at)
      from p
      join public.profiles r on r.referred_by is not null and r.referred_by <> r.id
      join public.profiles x on x.id = r.referred_by
      join lateral (
        select min(coalesce(s.approved_at, s.created_at)) as first_at
          from public.submissions s join public.tasks t on t.id = s.task_id
         where s.worker = r.id and s.status = 'approved' and t.poster not in (r.id, x.id)
      ) f on f.first_at >= p.starts_at and f.first_at < p.ends_at
     where p.pool_type = 'referrers' and (r.device_id is null or r.device_id = '' or r.device_id is distinct from x.device_id)
     group by r.referred_by
  )
  select (row_number() over (order by raw.score desc, raw.tb desc, raw.reached, raw.uid))::int,
         raw.uid, left(u.username, 2) || '***', raw.score, raw.tb
    from raw join public.profiles u on u.id = raw.uid
   where raw.score > 0 and not coalesce(u.is_admin, false) and coalesce(u.status, 'active') not in ('suspended','banned','blocked')
   order by 1 limit 10
$$;
revoke all on function public.contest_standings(uuid) from public, anon, authenticated;

create function public.get_public_leaderboard() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if coalesce((select value from public.settings where key = 'show_leaderboard'), 'false') <> 'true' then
    return jsonb_build_object('enabled', false, 'pools', '[]'::jsonb);
  end if;
  return jsonb_build_object('enabled', true, 'pools', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'type', p.pool_type, 'title', p.title, 'description', p.description,
      'ends_at', p.ends_at, 'prizes', p.prizes, 'labels', p.labels,
      'top', coalesce((select jsonb_agg(jsonb_build_object('rank', s.rank, 'user', s.masked, 'score', s.score) order by s.rank)
                         from public.contest_standings(p.id) s), '[]'::jsonb)) order by p.ends_at)
    from public.contest_pools p where p.is_active and p.awarded_at is null and p.starts_at <= now()), '[]'::jsonb));
end $$;
revoke all on function public.get_public_leaderboard() from public;
grant execute on function public.get_public_leaderboard() to anon, authenticated;

create function public.admin_contests() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Super admin only'; end if;
  return jsonb_build_object(
    'enabled', coalesce((select value from public.settings where key = 'show_leaderboard'), 'false') = 'true',
    'pools', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object(
        'top', coalesce((select jsonb_agg(to_jsonb(s) order by s.rank) from public.contest_standings(p.id) s where p.awarded_at is null), '[]'::jsonb),
        'winners', coalesce((select jsonb_agg(jsonb_build_object('rank', a.rank, 'masked', left(u.username,2)||'***', 'amount', a.amount) order by a.rank)
                               from public.contest_awards a join public.profiles u on u.id = a.user_id where a.pool_id = p.id), '[]'::jsonb)
      ) order by p.created_at desc) from public.contest_pools p), '[]'::jsonb));
end $$;

create function public.admin_set_leaderboard(p_on boolean) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Super admin only'; end if;
  insert into public.settings(key,value) values ('show_leaderboard', p_on::text) on conflict (key) do update set value = excluded.value;
end $$;

create function public.admin_save_contest(p jsonb) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_id uuid := nullif(p->>'id','')::uuid; v_prizes numeric[]; v_labels text[];
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Super admin only'; end if;
  select array_agg(x::numeric order by n) into v_prizes from jsonb_array_elements_text(p->'prizes') with ordinality e(x,n);
  select array_agg(left(x,60) order by n) into v_labels from jsonb_array_elements_text(p->'labels') with ordinality e(x,n);
  if v_id is null then
    insert into public.contest_pools(pool_type,title,description,starts_at,ends_at,prizes,labels,is_active)
    values (p->>'pool_type', trim(p->>'title'), coalesce(p->>'description',''), (p->>'starts_at')::timestamptz, (p->>'ends_at')::timestamptz, v_prizes, v_labels, coalesce((p->>'is_active')::boolean,false))
    returning id into v_id;
  else
    update public.contest_pools set pool_type = p->>'pool_type', title = trim(p->>'title'), description = coalesce(p->>'description',''),
      starts_at = (p->>'starts_at')::timestamptz, ends_at = (p->>'ends_at')::timestamptz, prizes = v_prizes, labels = v_labels,
      is_active = coalesce((p->>'is_active')::boolean,false)
    where id = v_id and awarded_at is null;
    if not found then raise exception 'This pool is already awarded and locked'; end if;
  end if;
  return v_id;
end $$;

-- p_winners is what the admin reviewed; if standings differ, nothing is paid
create function public.admin_award_contest(p_id uuid, p_winners uuid[]) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare p public.contest_pools; w record; v_now uuid[]; v_bypass text; v_amount numeric;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Super admin only'; end if;
  select * into p from public.contest_pools where id = p_id for update;
  if not found then raise exception 'Pool not found'; end if;
  if p.awarded_at is not null then raise exception 'Prizes were already awarded for this pool'; end if;
  if p.ends_at > now() then raise exception 'End the round before awarding'; end if;
  select coalesce(array_agg(s.user_id order by s.rank), '{}') into v_now from public.contest_standings(p_id) s where s.rank <= 3;
  if cardinality(v_now) = 0 then raise exception 'There are no eligible winners'; end if;
  if v_now is distinct from p_winners then raise exception 'Standings changed. Review them again.'; end if;

  v_bypass := coalesce(current_setting('app.bypass_profile_protect', true), '');
  for w in select * from public.contest_standings(p_id) s where s.rank <= 3 order by s.rank loop
    v_amount := p.prizes[w.rank];
    insert into public.contest_awards values (p_id, w.rank, w.user_id, v_amount, p.labels[w.rank], w.score);
    if v_amount > 0 then
      perform set_config('app.bypass_profile_protect','true',true);
      update public.profiles set balance = balance + v_amount where id = w.user_id;
      perform set_config('app.bypass_profile_protect', v_bypass, true);
      insert into public.transactions("user",type,amount,note,reference_type,reference_id)
      values (w.user_id,'admin_adjust',v_amount,'Contest prize #' || w.rank || ': ' || p.title,'contest_prize_' || w.rank, p_id);
    end if;
  end loop;
  update public.contest_pools set awarded_at = now(), is_active = false where id = p_id;
  return jsonb_build_object('title', p.title, 'winners', (
    select jsonb_agg(jsonb_build_object('rank', a.rank, 'username', left(u.username,2), 'amount', a.amount, 'label', a.label) order by a.rank)
      from public.contest_awards a join public.profiles u on u.id = a.user_id where a.pool_id = p_id));
end $$;

revoke all on function public.admin_contests(), public.admin_set_leaderboard(boolean), public.admin_save_contest(jsonb), public.admin_award_contest(uuid,uuid[]) from public, anon;
grant execute on function public.admin_contests(), public.admin_set_leaderboard(boolean), public.admin_save_contest(jsonb), public.admin_award_contest(uuid,uuid[]) to authenticated;
