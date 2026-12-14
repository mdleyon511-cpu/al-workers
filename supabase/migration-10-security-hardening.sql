-- AL Workers Phase 12 — Security hardening
-- Apply AFTER migration-9-admin-control-center.sql.
-- Idempotent. Does not change balances, payment limits, fees, escrow, or ledger rows.

-- Private profile records are visible only to the owner and admins with user-management permission.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles select" ON public.profiles;
DROP POLICY IF EXISTS "profiles update" ON public.profiles;
DROP POLICY IF EXISTS "profiles select own or authorized admins" ON public.profiles;
DROP POLICY IF EXISTS "profiles update own or authorized admins" ON public.profiles;

CREATE POLICY "profiles select own or authorized admins"
ON public.profiles FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = id OR public.can('users'));

CREATE POLICY "profiles update own or authorized admins"
ON public.profiles FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = id OR public.can('users'))
WITH CHECK ((SELECT auth.uid()) = id OR public.can('users'));

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.profiles TO authenticated;

-- Public-facing surfaces need only a stable profile id and username.
-- This deliberately owner-privileged, security-barrier view exposes no PII,
-- balance, referral data, account state, contact details or admin fields.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT id, username
FROM public.profiles;

REVOKE ALL ON TABLE public.public_profiles FROM PUBLIC;
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated;

-- Announcement votes are private per user; public pages receive aggregate counts only.
ALTER TABLE public.announcement_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "votes select" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes insert" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes update" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes delete" ON public.announcement_votes;
DROP POLICY IF EXISTS "votes select own" ON public.announcement_votes;

CREATE POLICY "votes select own"
ON public.announcement_votes FOR SELECT TO authenticated
USING ("user" = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.announcement_votes FROM anon, authenticated;
GRANT SELECT ON TABLE public.announcement_votes TO authenticated;

CREATE OR REPLACE FUNCTION public.get_announcement_vote_summary()
RETURNS TABLE (
  announcement_id uuid,
  upvotes bigint,
  downvotes bigint,
  my_vote integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    v.announcement_id,
    count(*) FILTER (WHERE v.vote = 1)::bigint AS upvotes,
    count(*) FILTER (WHERE v.vote = -1)::bigint AS downvotes,
    max(v.vote) FILTER (WHERE v."user" = (SELECT auth.uid()))::integer AS my_vote
  FROM public.announcement_votes AS v
  GROUP BY v.announcement_id;
$$;

CREATE OR REPLACE FUNCTION public.set_announcement_vote(
  p_announcement uuid,
  p_vote integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_announcement IS NULL THEN
    RAISE EXCEPTION 'Announcement is required';
  END IF;

  IF p_vote IS NULL THEN
    DELETE FROM public.announcement_votes
    WHERE announcement_id = p_announcement AND "user" = auth.uid();
    RETURN;
  END IF;

  IF p_vote NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Vote must be 1 or -1';
  END IF;

  INSERT INTO public.announcement_votes (announcement_id, "user", vote)
  VALUES (p_announcement, auth.uid(), p_vote)
  ON CONFLICT (announcement_id, "user")
  DO UPDATE SET vote = EXCLUDED.vote;
END;
$$;

REVOKE ALL ON FUNCTION public.get_announcement_vote_summary() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_announcement_vote(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_announcement_vote_summary() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_announcement_vote(uuid, integer) TO authenticated;

-- Referral history returns only the current user's referred usernames and dates.
CREATE OR REPLACE FUNCTION public.get_my_referrals()
RETURNS TABLE (username text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.username, p.created_at
  FROM public.profiles AS p
  WHERE auth.uid() IS NOT NULL
    AND p.referred_by = (SELECT auth.uid())
  ORDER BY p.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_referrals() TO authenticated;

NOTIFY pgrst, 'reload schema';
