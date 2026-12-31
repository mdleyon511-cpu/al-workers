-- Phase 6 follow-up: make the internal device bonus table explicitly
-- inaccessible to API roles. The SECURITY DEFINER claim RPC remains the only
-- application path and continues to bypass normal table RLS as its owner.

REVOKE ALL ON TABLE public.device_bonus_claims
  FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS device_bonus_claims_deny_api
  ON public.device_bonus_claims;

CREATE POLICY device_bonus_claims_deny_api
  ON public.device_bonus_claims
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
