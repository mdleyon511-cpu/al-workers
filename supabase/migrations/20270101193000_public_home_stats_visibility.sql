-- Public homepage statistics visibility and aggregate-only read API.
-- Reuses public.settings; no private profile or wallet fields are exposed.

BEGIN;

INSERT INTO public.settings (key, value)
VALUES ('show_public_stats', 'false')
ON CONFLICT DO NOTHING;

GRANT UPDATE (value) ON TABLE public.settings TO authenticated;

DROP POLICY IF EXISTS "Platform admins can update public stats visibility"
  ON public.settings;

CREATE POLICY "Platform admins can update public stats visibility"
  ON public.settings
  FOR UPDATE
  TO authenticated
  USING (
    key = 'show_public_stats'
    AND (public.is_admin_safe() OR public.can('platform_settings'))
  )
  WITH CHECK (
    key = 'show_public_stats'
    AND (public.is_admin_safe() OR public.can('platform_settings'))
  );

CREATE OR REPLACE FUNCTION public.get_public_home_stats()
RETURNS TABLE (
  total_users bigint,
  completed_tasks bigint,
  total_paid_usdt numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    (SELECT pg_catalog.count(*)::bigint FROM public.profiles),
    (SELECT pg_catalog.count(*)::bigint
       FROM public.submissions
      WHERE status = 'approved'),
    (SELECT COALESCE(pg_catalog.sum(tx.amount), 0::numeric)
       FROM public.transactions AS tx
      WHERE tx.type = 'task_earning'
        AND tx.amount > 0)
  WHERE EXISTS (
    SELECT 1
      FROM public.settings AS s
     WHERE s.key = 'show_public_stats'
       AND pg_catalog.lower(pg_catalog.btrim(s.value)) = 'true'
  );
$function$;

REVOKE ALL ON FUNCTION public.get_public_home_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_home_stats() TO anon, authenticated;

COMMIT;
