-- AL Workers Phase 07: Support Center & Helpdesk
-- Additive and safe to re-run. Preserves existing tickets and conversations.

alter table public.profiles
  add column if not exists admin_permissions text[] not null default '{}';

alter table public.support_tickets
  add column if not exists category text not null default 'general',
  add column if not exists attachment_path text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_category_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_category_check
      check (category in ('payment', 'task', 'account', 'general'));
  end if;
end $$;

create or replace function public.can(p_permission text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_admin() or p_permission = any (
    coalesce((select admin_permissions from public.profiles where id = auth.uid()), '{}')
  )
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'support-attachments',
  'support-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "support attachments read" on storage.objects;
create policy "support attachments read"
on storage.objects for select
to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can('support')
  )
);

drop policy if exists "support attachments upload" on storage.objects;
create policy "support attachments upload"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'support-attachments'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "support attachments delete" on storage.objects;
create policy "support attachments delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.can('support')
  )
);
