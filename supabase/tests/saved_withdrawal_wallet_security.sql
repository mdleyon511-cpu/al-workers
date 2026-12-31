-- Read-only security assertions for Saved USDT (BEP-20) withdrawal addresses.
-- Behavioral two-user isolation and snapshot tests run on isolated staging only.
DO $saved_wallet_security$
DECLARE
  v_rls boolean;
  v_policy_count integer;
  v_constraint text;
  v_trigger_count integer;
  v_function_definer boolean;
BEGIN
  SELECT c.relrowsecurity INTO v_rls
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname='saved_withdrawal_wallets' AND c.relkind='r';
  IF COALESCE(v_rls,false) IS NOT TRUE THEN RAISE EXCEPTION 'saved wallet RLS missing'; END IF;

  SELECT count(*) INTO v_policy_count FROM pg_policies
  WHERE schemaname='public' AND tablename='saved_withdrawal_wallets'
    AND roles=ARRAY['authenticated']::name[]
    AND policyname IN ('saved_withdrawal_wallets_select_own','saved_withdrawal_wallets_insert_own','saved_withdrawal_wallets_update_own','saved_withdrawal_wallets_delete_own');
  IF v_policy_count<>4 THEN RAISE EXCEPTION 'Expected four owner-only policies, found %',v_policy_count; END IF;

  IF has_table_privilege('anon','public.saved_withdrawal_wallets','SELECT')
     OR has_table_privilege('anon','public.saved_withdrawal_wallets','INSERT')
     OR has_table_privilege('anon','public.saved_withdrawal_wallets','UPDATE')
     OR has_table_privilege('anon','public.saved_withdrawal_wallets','DELETE') THEN
    RAISE EXCEPTION 'anon retains saved wallet access';
  END IF;

  IF NOT has_table_privilege('authenticated','public.saved_withdrawal_wallets','SELECT')
     OR NOT has_table_privilege('authenticated','public.saved_withdrawal_wallets','INSERT')
     OR NOT has_table_privilege('authenticated','public.saved_withdrawal_wallets','UPDATE')
     OR NOT has_table_privilege('authenticated','public.saved_withdrawal_wallets','DELETE')
     OR has_table_privilege('authenticated','public.saved_withdrawal_wallets','TRUNCATE') THEN
    RAISE EXCEPTION 'authenticated grants are incomplete or excessive';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid='public.saved_withdrawal_wallets'::regclass
       AND contype='u'
       AND pg_get_constraintdef(oid)='UNIQUE (user_id)'
  ) THEN RAISE EXCEPTION 'unique user_id constraint missing'; END IF;

  SELECT pg_get_constraintdef(oid) INTO v_constraint FROM pg_constraint
  WHERE conrelid='public.saved_withdrawal_wallets'::regclass
    AND conname='saved_withdrawal_wallets_bep20_address_check';
  IF v_constraint IS NULL OR v_constraint NOT LIKE '%wallet_address ~* %0x%' THEN
    RAISE EXCEPTION 'BEP-20 address format constraint missing';
  END IF;

  SELECT count(*) INTO v_trigger_count FROM pg_trigger
  WHERE tgrelid='public.withdrawals'::regclass
    AND tgname='withdrawals_destination_address_immutable'
    AND NOT tgisinternal AND tgenabled='O';
  IF v_trigger_count<>1 THEN RAISE EXCEPTION 'USDT destination immutable trigger missing'; END IF;

  SELECT p.prosecdef INTO v_function_definer FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='prevent_withdrawal_destination_change'
    AND pg_get_function_identity_arguments(p.oid)='';
  IF COALESCE(v_function_definer,true) IS NOT FALSE THEN
    RAISE EXCEPTION 'snapshot trigger function unexpectedly SECURITY DEFINER';
  END IF;

  IF has_function_privilege('anon','public.prevent_withdrawal_destination_change()','EXECUTE')
     OR has_function_privilege('authenticated','public.prevent_withdrawal_destination_change()','EXECUTE') THEN
    RAISE EXCEPTION 'client execute granted on internal trigger function';
  END IF;

  RAISE NOTICE 'PASS: owner-only RLS, least-privilege grants, unique default, BEP-20 validation and immutable USDT destination snapshot';
END;
$saved_wallet_security$;
