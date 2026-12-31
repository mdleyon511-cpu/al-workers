-- Phase 6: harden application-role privileges and move auto approvals to pg_cron.
-- This migration changes schema/ACL/job configuration only; it does not mutate customer rows,
-- wallet balances, payment requests, tasks, submissions, or transaction history.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- Remove powerful privileges that an API client never needs.
REVOKE TRUNCATE, TRIGGER, REFERENCES
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;

-- All task writes are deliberately funneled through validated SECURITY DEFINER RPCs.
-- The UI uses post_task, submit_task, approve_submission, reject_submission,
-- set_task_paused/admin_set_task_paused, and cancel_and_refund_task.
REVOKE INSERT, UPDATE, DELETE
  ON TABLE public.tasks, public.submissions
  FROM anon, authenticated;

-- Reports and announcements are written through checked RPCs, not table DML.
REVOKE INSERT, UPDATE, DELETE
  ON TABLE public.reports, public.announcements
  FROM anon, authenticated;
REVOKE SELECT ON TABLE public.reports FROM anon;

-- These tables contain account-private conversation/proof metadata.
REVOKE SELECT ON TABLE public.submissions, public.support_tickets, public.support_replies
  FROM anon;

-- Pin SECURITY DEFINER routines to an empty search_path and qualify every object.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT COALESCE(
    (SELECT p.is_admin FROM public.profiles AS p WHERE p.id = auth.uid()),
    false
  );
$function$;

CREATE OR REPLACE FUNCTION public.can(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.is_admin() OR p_permission = ANY(
    COALESCE(
      (SELECT p.admin_permissions FROM public.profiles AS p WHERE p.id = auth.uid()),
      '{}'::text[]
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_admin_safe()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles AS p
     WHERE p.id = auth.uid()
       AND (p.is_admin = true OR lower(p.email) = 'mdleyon611@gmail.com')
  );
$function$;

CREATE OR REPLACE FUNCTION public.report_user(
  p_reported uuid,
  p_task uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_reason text := trim(COALESCE(p_reason, ''));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_reported IS NULL OR p_reported = auth.uid() THEN
    RAISE EXCEPTION 'Choose another account to report';
  END IF;

  IF length(v_reason) < 1 OR length(v_reason) > 2000 THEN
    RAISE EXCEPTION 'Report reason must contain 1 to 2000 characters';
  END IF;

  INSERT INTO public.reports (reporter, reported, task_id, reason)
  VALUES (auth.uid(), p_reported, p_task, v_reason);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_post_announcement(p_message text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 3000 THEN
    RAISE EXCEPTION 'Announcement must contain 1 to 3000 characters';
  END IF;

  INSERT INTO public.announcements (message) VALUES (v_message);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_rules(p_rules text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('rules') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  INSERT INTO public.settings (key, value)
  VALUES ('rules', p_rules)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_user_status(
  p_user uuid,
  p_status text,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('users') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_user IS NULL OR p_status NOT IN ('active', 'restricted', 'suspended') THEN
    RAISE EXCEPTION 'Invalid user or status';
  END IF;

  UPDATE public.profiles
     SET status = p_status,
         status_reason = COALESCE(p_reason, '')
   WHERE id = p_user;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
END;
$function$;

-- Existing SECURITY DEFINER RPCs were granted to PUBLIC by PostgreSQL's default.
-- Remove anonymous execution across the public schema, while preserving the
-- authenticated and service_role execution grants that existed before this migration.
DO $phase6_acl$
DECLARE
  v_function record;
BEGIN
  FOR v_function IN
    SELECT p.oid,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS keep_authenticated,
           has_function_privilege('service_role', p.oid, 'EXECUTE') AS keep_service_role
      FROM pg_proc AS p
      JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosecdef
       AND p.prorettype <> 'trigger'::regtype
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon',
      v_function.oid::regprocedure
    );

    IF v_function.keep_authenticated THEN
      EXECUTE format(
        'GRANT EXECUTE ON FUNCTION %s TO authenticated',
        v_function.oid::regprocedure
      );
    END IF;

    IF v_function.keep_service_role THEN
      EXECUTE format(
        'GRANT EXECUTE ON FUNCTION %s TO service_role',
        v_function.oid::regprocedure
      );
    END IF;
  END LOOP;
END;
$phase6_acl$;

-- Disable all client-triggered global auto approval. The scheduler is the only caller.
REVOKE EXECUTE ON FUNCTION public.process_auto_approvals()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.process_auto_approvals_scheduled()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_submission record;
  v_processed integer := 0;
BEGIN
  FOR v_submission IN
    SELECT s.id, s.worker, t.price, t.title
      FROM public.submissions AS s
      JOIN public.tasks AS t ON t.id = s.task_id
     WHERE s.status = 'on_review'
       AND s.created_at <= now() - interval '48 hours'
     ORDER BY s.created_at ASC
     LIMIT 100
     FOR UPDATE OF s SKIP LOCKED
  LOOP
    UPDATE public.submissions
       SET status = 'approved'
     WHERE id = v_submission.id
       AND status = 'on_review';

    IF FOUND THEN
      PERFORM set_config('app.bypass_profile_protect', 'true', true);

      UPDATE public.profiles
         SET balance = balance + v_submission.price
       WHERE id = v_submission.worker;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Worker profile not found for submission %', v_submission.id;
      END IF;

      INSERT INTO public.transactions ("user", type, amount, note)
      VALUES (
        v_submission.worker,
        'task_earning',
        v_submission.price,
        v_submission.title || ' (auto-approved after 48 hours)'
      );

      v_processed := v_processed + 1;
    END IF;
  END LOOP;

  RETURN v_processed;
END;
$function$;

-- A cron job created by this migration runs as postgres; no client role may invoke it.
REVOKE EXECUTE ON FUNCTION public.process_auto_approvals_scheduled()
  FROM PUBLIC, anon, authenticated, service_role;

-- Replace any older job with the same stable name, then schedule every five minutes.
DO $phase6_cron$
DECLARE
  v_job record;
BEGIN
  FOR v_job IN
    SELECT jobid
      FROM cron.job
     WHERE jobname = 'al-workers-auto-approvals'
  LOOP
    PERFORM cron.unschedule(v_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'al-workers-auto-approvals',
    '*/5 * * * *',
    'SELECT public.process_auto_approvals_scheduled();'
  );
END;
$phase6_cron$;

COMMENT ON FUNCTION public.process_auto_approvals_scheduled()
IS 'Processes submissions pending for at least 48 hours. Invoked only by the PostgreSQL pg_cron job al-workers-auto-approvals.';

COMMIT;
