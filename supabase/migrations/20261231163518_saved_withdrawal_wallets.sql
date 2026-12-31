BEGIN;

CREATE TABLE IF NOT EXISTS public.saved_withdrawal_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  wallet_address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_withdrawal_wallets_bep20_address_check
    CHECK (wallet_address ~* '^0x[0-9a-f]{40}$')
);

DO $saved_wallet_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.saved_withdrawal_wallets'::regclass
       AND conname = 'saved_withdrawal_wallets_bep20_address_check'
  ) THEN
    ALTER TABLE public.saved_withdrawal_wallets
      ADD CONSTRAINT saved_withdrawal_wallets_bep20_address_check
      CHECK (wallet_address ~* '^0x[0-9a-f]{40}$');
  END IF;
END;
$saved_wallet_constraints$;

ALTER TABLE public.saved_withdrawal_wallets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.saved_withdrawal_wallets
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.saved_withdrawal_wallets TO authenticated;

DROP POLICY IF EXISTS saved_withdrawal_wallets_select_own
  ON public.saved_withdrawal_wallets;
CREATE POLICY saved_withdrawal_wallets_select_own
  ON public.saved_withdrawal_wallets
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_withdrawal_wallets_insert_own
  ON public.saved_withdrawal_wallets;
CREATE POLICY saved_withdrawal_wallets_insert_own
  ON public.saved_withdrawal_wallets
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_withdrawal_wallets_update_own
  ON public.saved_withdrawal_wallets;
CREATE POLICY saved_withdrawal_wallets_update_own
  ON public.saved_withdrawal_wallets
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS saved_withdrawal_wallets_delete_own
  ON public.saved_withdrawal_wallets;
CREATE POLICY saved_withdrawal_wallets_delete_own
  ON public.saved_withdrawal_wallets
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.set_saved_withdrawal_wallet_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_saved_withdrawal_wallet_updated_at()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS saved_withdrawal_wallets_set_updated_at
  ON public.saved_withdrawal_wallets;
CREATE TRIGGER saved_withdrawal_wallets_set_updated_at
  BEFORE UPDATE ON public.saved_withdrawal_wallets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_saved_withdrawal_wallet_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_withdrawal_destination_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF OLD.payment_method = 'usdt_bep20'
     AND NEW.address IS DISTINCT FROM OLD.address THEN
    RAISE EXCEPTION USING
      ERRCODE = '55000',
      MESSAGE = 'USDT withdrawal destination address is immutable after submission';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_withdrawal_destination_change()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS withdrawals_destination_address_immutable
  ON public.withdrawals;
CREATE TRIGGER withdrawals_destination_address_immutable
  BEFORE UPDATE OF address ON public.withdrawals
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_withdrawal_destination_change();

COMMENT ON TABLE public.saved_withdrawal_wallets IS
  'Private, owner-only default public receiving address for USDT on BNB Smart Chain (BEP-20).';

COMMENT ON COLUMN public.withdrawals.address IS
  'Immutable destination snapshot for USDT captured when the withdrawal request is submitted.';

NOTIFY pgrst, 'reload schema';
COMMIT;
