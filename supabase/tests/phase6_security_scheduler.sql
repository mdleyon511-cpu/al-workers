-- Read-only Phase 6 assertions. Run after the Phase 6 security and profile-directory migrations.
DO $phase6_security_assertions$
DECLARE
  v_job_count integer;
BEGIN
  IF has_table_privilege('anon', 'public.tasks', 'INSERT')
     OR has_table_privilege('authenticated', 'public.tasks', 'INSERT')
     OR has_table_privilege('authenticated', 'public.tasks', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.tasks', 'DELETE')
     OR has_table_privilege('authenticated', 'public.tasks', 'TRUNCATE') THEN
    RAISE EXCEPTION 'Task direct-write privileges remain';
  END IF;

  IF has_table_privilege('anon', 'public.submissions', 'SELECT')
     OR has_table_privilege('anon', 'public.submissions', 'INSERT')
     OR has_table_privilege('authenticated', 'public.submissions', 'INSERT')
     OR has_table_privilege('authenticated', 'public.submissions', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.submissions', 'DELETE')
     OR has_table_privilege('authenticated', 'public.submissions', 'TRUNCATE') THEN
    RAISE EXCEPTION 'Submission direct-access privileges remain';
  END IF;

  IF has_table_privilege('anon', 'public.reports', 'SELECT')
     OR has_table_privilege('anon', 'public.support_tickets', 'SELECT')
     OR has_table_privilege('anon', 'public.support_replies', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous private-table read privilege remains';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_class AS c
      JOIN pg_namespace AS n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = 'public_profiles'
       AND c.relkind = 'r'
       AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'public_profiles must be a real RLS-protected table';
  END IF;

  IF has_table_privilege('anon', 'public.public_profiles', 'INSERT')
     OR has_table_privilege('anon', 'public.public_profiles', 'UPDATE')
     OR has_table_privilege('anon', 'public.public_profiles', 'DELETE')
     OR has_table_privilege('authenticated', 'public.public_profiles', 'INSERT')
     OR has_table_privilege('authenticated', 'public.public_profiles', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.public_profiles', 'DELETE')
     OR NOT has_table_privilege('anon', 'public.public_profiles', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.public_profiles', 'SELECT') THEN
    RAISE EXCEPTION 'public_profiles grants are incorrect';
  END IF;

  IF (SELECT count(*) FROM public.public_profiles) <> (SELECT count(*) FROM public.profiles)
     OR EXISTS (
       SELECT 1 FROM public.profiles AS p
        WHERE NOT EXISTS (SELECT 1 FROM public.public_profiles AS pp WHERE pp.id = p.id AND pp.username = p.username)
     ) THEN
    RAISE EXCEPTION 'public profile directory is out of sync with profiles';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_views
     WHERE schemaname = 'public' AND viewname = 'public_profiles'
  ) THEN
    RAISE EXCEPTION 'SECURITY DEFINER public_profiles view still exists';
  END IF;

  IF has_table_privilege('anon', 'public.device_bonus_claims', 'SELECT')
     OR has_table_privilege('anon', 'public.device_bonus_claims', 'INSERT')
     OR has_table_privilege('authenticated', 'public.device_bonus_claims', 'SELECT')
     OR has_table_privilege('authenticated', 'public.device_bonus_claims', 'INSERT')
     OR NOT EXISTS (
       SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'device_bonus_claims'
          AND policyname = 'device_bonus_claims_deny_api'
          AND cmd = 'ALL'
          AND qual = 'false'
          AND with_check = 'false'
     ) THEN
    RAISE EXCEPTION 'Internal device bonus claims API access is not explicitly denied';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'tasks_poster_fkey'
       AND conrelid = 'public.tasks'::regclass
       AND confrelid = 'public.public_profiles'::regclass
       AND convalidated
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'submissions_worker_fkey'
       AND conrelid = 'public.submissions'::regclass
       AND confrelid = 'public.public_profiles'::regclass
       AND convalidated
  ) THEN
    RAISE EXCEPTION 'PostgREST public profile relationships are not validated';
  END IF;

  IF has_function_privilege('anon', 'public.report_user(uuid,uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.report_user(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'report_user execution grants are incorrect';
  END IF;

  IF has_function_privilege('anon', 'public.process_auto_approvals()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.process_auto_approvals()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.process_auto_approvals()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Client/global auto approval RPC must not be executable';
  END IF;

  IF has_function_privilege('anon', 'public.process_auto_approvals_scheduled()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.process_auto_approvals_scheduled()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.process_auto_approvals_scheduled()', 'EXECUTE')
     OR NOT has_function_privilege('postgres', 'public.process_auto_approvals_scheduled()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Scheduled auto approval function execution grants are incorrect';
  END IF;

  SELECT count(*) INTO v_job_count
    FROM cron.job
   WHERE jobname = 'al-workers-auto-approvals'
     AND schedule = '*/5 * * * *'
     AND active;

  IF v_job_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one active auto-approval cron job, found %', v_job_count;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_proc AS p
      JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosecdef
       AND p.prorettype <> 'trigger'::regtype
       AND has_function_privilege('anon', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Anonymous execution remains on a public SECURITY DEFINER function';
  END IF;

  RAISE NOTICE 'PASS: direct write lockdown, private anon read lockdown, safe public profile table and FK relationships, definer RPC grants, and pg_cron schedule';
END;
$phase6_security_assertions$;

-- The configured business settings and historical minimum-reward rows are inspected,
-- not modified, by this suite.
SELECT
  (SELECT count(*) FROM public.tasks WHERE price < 0.02)::integer AS historical_below_floor_tasks,
  (SELECT count(*) FROM public.wallet_ledger_entries)::integer AS ledger_rows,
  (SELECT count(*) FROM storage.objects WHERE bucket_id = 'proofs')::integer AS proof_objects,
  b.public AS proof_bucket_is_public
FROM storage.buckets AS b
WHERE b.id = 'proofs';
