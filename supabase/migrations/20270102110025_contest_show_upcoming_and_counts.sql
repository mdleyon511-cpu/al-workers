do $m$
declare d text;
begin
  -- standings return every eligible participant; callers take the top 10
  d := pg_get_functiondef('public.contest_standings(uuid)'::regprocedure);
  d := replace(d, 'order by 1 limit 10', 'order by 1');
  if d like '%limit 10%' then raise exception 'standings patch failed'; end if;
  execute d;

  -- public page: also show active pools that have not started yet
  d := pg_get_functiondef('public.get_public_leaderboard()'::regprocedure);
  d := replace(d, '''ends_at'', p.ends_at,', '''starts_at'', p.starts_at, ''ends_at'', p.ends_at,');
  d := replace(d, 'from public.contest_standings(p.id) s), ', 'from public.contest_standings(p.id) s where s.rank <= 10), ');
  d := replace(d, ' and p.starts_at <= now()', '');
  if d not like '%s.rank <= 10%' or d like '%p.starts_at <= now()%' or d not like '%''starts_at''%' then raise exception 'public patch failed'; end if;
  execute d;

  d := pg_get_functiondef('public.admin_contests()'::regprocedure);
  d := replace(d, 'from public.contest_standings(p.id) s where p.awarded_at is null), ''[]''::jsonb),',
    'from public.contest_standings(p.id) s where p.awarded_at is null and s.rank <= 10), ''[]''::jsonb),
        ''participants'', (select count(*) from public.contest_standings(p.id)),');
  if d not like '%participants%' then raise exception 'admin patch failed'; end if;
  execute d;
end $m$;
