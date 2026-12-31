-- Phase 6 follow-up: replace the SECURITY DEFINER public profile view with
-- a narrowly-scoped, RLS-protected two-column table, retaining PostgREST joins.

DROP VIEW IF EXISTS public.public_profiles;

CREATE TABLE public.public_profiles (
  id uuid PRIMARY KEY,
  username text NOT NULL,
  CONSTRAINT public_profiles_id_fkey
    FOREIGN KEY (id) REFERENCES public.profiles(id) ON DELETE CASCADE
);

ALTER TABLE public.public_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY public_profiles_read
  ON public.public_profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE ALL ON TABLE public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated;

INSERT INTO public.public_profiles (id, username)
SELECT id, username
FROM public.profiles
ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username;

CREATE OR REPLACE FUNCTION public.sync_public_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.public_profiles WHERE id = OLD.id;
    RETURN OLD;
  END IF;

  INSERT INTO public.public_profiles (id, username)
  VALUES (NEW.id, NEW.username)
  ON CONFLICT (id) DO UPDATE
    SET username = EXCLUDED.username;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.sync_public_profile() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER profiles_sync_public_profile_insert_delete
AFTER INSERT OR DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_public_profile();

CREATE TRIGGER profiles_sync_public_profile_username
AFTER UPDATE OF username ON public.profiles
FOR EACH ROW
WHEN (OLD.username IS DISTINCT FROM NEW.username)
EXECUTE FUNCTION public.sync_public_profile();

ALTER TABLE public.tasks
  RENAME CONSTRAINT tasks_poster_fkey TO tasks_poster_profiles_fkey;
ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_poster_fkey
  FOREIGN KEY (poster) REFERENCES public.public_profiles(id);

ALTER TABLE public.submissions
  RENAME CONSTRAINT submissions_worker_fkey TO submissions_worker_profiles_fkey;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_worker_fkey
  FOREIGN KEY (worker) REFERENCES public.public_profiles(id);

ALTER TABLE public.withdrawals
  RENAME CONSTRAINT withdrawals_user_fkey TO withdrawals_user_profiles_fkey;
ALTER TABLE public.withdrawals
  ADD CONSTRAINT withdrawals_user_fkey
  FOREIGN KEY ("user") REFERENCES public.public_profiles(id);

ALTER TABLE public.add_fund_requests
  RENAME CONSTRAINT add_fund_requests_user_fkey TO add_fund_requests_user_profiles_fkey;
ALTER TABLE public.add_fund_requests
  ADD CONSTRAINT add_fund_requests_user_fkey
  FOREIGN KEY ("user") REFERENCES public.public_profiles(id);

ALTER TABLE public.support_tickets
  RENAME CONSTRAINT support_tickets_user_fkey TO support_tickets_user_profiles_fkey;
ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_user_fkey
  FOREIGN KEY ("user") REFERENCES public.public_profiles(id);

ALTER TABLE public.reports
  RENAME CONSTRAINT reports_reported_fkey TO reports_reported_profiles_fkey;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_reported_fkey
  FOREIGN KEY (reported) REFERENCES public.public_profiles(id);

DO $phase6_trigger_grants$
DECLARE
  v_function record;
BEGIN
  FOR v_function IN
    SELECT p.oid
      FROM pg_proc AS p
      JOIN pg_namespace AS n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prorettype = 'trigger'::regtype
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',
      v_function.oid::regprocedure
    );
  END LOOP;
END;
$phase6_trigger_grants$;

COMMENT ON TABLE public.public_profiles
IS 'Public, minimal profile directory containing only user id and username; separate from private profiles.';

COMMIT;
