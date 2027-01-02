alter table public.announcements add column title text check (title is null or length(title) <= 120);

drop function public.admin_post_announcement(text);
create function public.admin_post_announcement(p_message text, p_title text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare v_message text := trim(coalesce(p_message, '')); v_title text := nullif(trim(coalesce(p_title, '')), '');
begin
  if auth.uid() is null or not public.can('announcements') then raise exception 'Not allowed'; end if;
  if length(v_message) < 1 or length(v_message) > 3000 then raise exception 'Announcement must contain 1 to 3000 characters'; end if;
  if length(v_title) > 120 then raise exception 'Title must be 120 characters or fewer'; end if;
  insert into public.announcements (title, message) values (v_title, v_message);
end $$;

drop function public.admin_update_announcement(uuid, text);
create function public.admin_update_announcement(p_id uuid, p_message text, p_title text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare v_message text := trim(coalesce(p_message, '')); v_title text := nullif(trim(coalesce(p_title, '')), '');
begin
  if auth.uid() is null or not public.can('announcements') then raise exception 'Not allowed'; end if;
  if length(v_message) < 1 or length(v_message) > 3000 then raise exception 'Announcement must contain 1 to 3000 characters'; end if;
  if length(v_title) > 120 then raise exception 'Title must be 120 characters or fewer'; end if;
  -- null p_title means "leave as is"; an empty string clears it
  update public.announcements set message = v_message, title = case when p_title is null then title else v_title end where id = p_id;
  if not found then raise exception 'Announcement not found'; end if;
end $$;

revoke all on function public.admin_post_announcement(text,text), public.admin_update_announcement(uuid,text,text) from public, anon;
grant execute on function public.admin_post_announcement(text,text), public.admin_update_announcement(uuid,text,text) to authenticated;

do $m$
declare d text;
begin
  d := pg_get_functiondef('public.notify_announcement_published()'::regprocedure);
  d := replace(d, '''New announcement''', 'coalesce(NEW.title, ''New announcement'')');
  if d not like '%NEW.title%' then raise exception 'notify patch failed'; end if;
  execute d;
  d := pg_get_functiondef('public.capture_admin_audit_log()'::regprocedure);
  d := replace(d, 'v_before->>''message'' IS DISTINCT FROM v_after->>''message''',
    '(v_before->>''message'' IS DISTINCT FROM v_after->>''message'' OR v_before->>''title'' IS DISTINCT FROM v_after->>''title'')');
  if d not like '%v_after->>''title''%' then raise exception 'audit patch failed'; end if;
  execute d;
end $m$;
