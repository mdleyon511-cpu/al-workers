-- AL Workers Phase 1 — private screenshot proof storage.
-- Idempotent; no table data or balance/payment logic is modified.
-- Run only after confirming the production project and creating/verifying a backup.

begin;

-- Private screenshot proofs: owners upload; workers, task posters and task-authorized admins read.
create or replace function public.proof_object_path(p_value text)
returns text
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_path text;
begin
  if p_value is null or pg_catalog.btrim(p_value) = '' then
    return null;
  end if;

  if pg_catalog.strpos(p_value, '/storage/v1/object/') > 0 then
    v_path := pg_catalog.split_part(p_value, '/storage/v1/object/', 2);
    v_path := pg_catalog.split_part(v_path, '?', 1);
    v_path := pg_catalog.regexp_replace(v_path, '^(public|sign|authenticated)/proofs/', '');
  else
    v_path := pg_catalog.ltrim(pg_catalog.btrim(p_value), '/');
  end if;

  if v_path is null or v_path = '' or v_path ~ '(^|/)\.\.?(/|$)' then
    return null;
  end if;

  return v_path;
end;
$$;

revoke all on function public.proof_object_path(text) from public, anon;
grant execute on function public.proof_object_path(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'proofs',
  'proofs',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "proofs public read" on storage.objects;
drop policy if exists "proofs upload" on storage.objects;
drop policy if exists "proofs delete" on storage.objects;
drop policy if exists "proofs authorized read" on storage.objects;
drop policy if exists "proofs owner upload" on storage.objects;

create policy "proofs authorized read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'proofs'
  and (select auth.uid()) is not null
  and exists (
    select 1
    from public.submissions as s
    join public.tasks as t on t.id = s.task_id
    where public.proof_object_path(s.screenshot_url) = storage.objects.name
      and (
        (storage.foldername(storage.objects.name))[1] = s.worker::text
        or (
          (storage.foldername(storage.objects.name))[1] = 'proofs'
          and (storage.foldername(storage.objects.name))[2] = s.worker::text
        )
      )
      and (
        s.worker = (select auth.uid())
        or t.poster = (select auth.uid())
        or public.can('tasks')
      )
  )
);

create policy "proofs owner upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'proofs'
  and (select auth.uid()) is not null
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~* '\.(png|jpe?g|webp|gif)$'
  and lower(coalesce(metadata->>'mimetype', '')) in (
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif'
  )
);

-- Deliberately no DELETE or UPDATE policy: proof objects cannot be replaced or removed by clients.

commit;
