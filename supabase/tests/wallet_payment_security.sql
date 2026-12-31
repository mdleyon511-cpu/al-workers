-- AL Workers Phase 3 — read-only financial security verification.
-- Run after migrations 14–17 with a database role that can inspect catalog data.
DO $phase3$
DECLARE
  mismatches integer;
  unbalanced integer;
  missing_ledger integer;
BEGIN
  IF has_table_privilege('anon','public.transactions','SELECT')
     OR has_table_privilege('anon','public.withdrawals','SELECT')
     OR has_table_privilege('anon','public.add_fund_requests','SELECT')
     OR has_table_privilege('anon','public.transactions','TRUNCATE')
     OR has_table_privilege('anon','public.withdrawals','TRUNCATE')
     OR has_table_privilege('anon','public.add_fund_requests','TRUNCATE') THEN
    RAISE EXCEPTION 'anon retains financial read or truncate access';
  END IF;
  IF has_table_privilege('authenticated','public.transactions','INSERT')
     OR has_table_privilege('authenticated','public.transactions','UPDATE')
     OR has_table_privilege('authenticated','public.transactions','DELETE')
     OR has_table_privilege('authenticated','public.transactions','TRUNCATE')
     OR has_table_privilege('authenticated','public.withdrawals','INSERT')
     OR has_table_privilege('authenticated','public.withdrawals','UPDATE')
     OR has_table_privilege('authenticated','public.withdrawals','DELETE')
     OR has_table_privilege('authenticated','public.withdrawals','TRUNCATE')
     OR has_table_privilege('authenticated','public.add_fund_requests','INSERT')
     OR has_table_privilege('authenticated','public.add_fund_requests','UPDATE')
     OR has_table_privilege('authenticated','public.add_fund_requests','DELETE')
     OR has_table_privilege('authenticated','public.add_fund_requests','TRUNCATE') THEN
    RAISE EXCEPTION 'authenticated retains direct financial write or truncate access';
  END IF;
  IF NOT has_table_privilege('authenticated','public.transactions','SELECT')
     OR NOT has_table_privilege('authenticated','public.withdrawals','SELECT')
     OR NOT has_table_privilege('authenticated','public.add_fund_requests','SELECT') THEN
    RAISE EXCEPTION 'authenticated financial history SELECT grant is missing';
  END IF;
  IF has_function_privilege('anon','public.create_usdt_add_fund_request(numeric,text,text,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.create_mobile_add_fund_request(numeric,text,text,text,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.request_withdrawal(numeric,text,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.request_mobile_withdrawal(numeric,text,text,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.admin_verify_add_fund(uuid,text)','EXECUTE')
     OR has_function_privilege('anon','public.admin_reject_add_fund(uuid,text)','EXECUTE')
     OR has_function_privilege('anon','public.admin_reject_withdrawal(uuid,text)','EXECUTE')
     OR has_function_privilege('anon','public.admin_complete_withdrawal(uuid,text)','EXECUTE')
     OR has_function_privilege('anon','public.admin_adjust_balance(uuid,numeric,text,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute a restricted financial RPC';
  END IF;
  IF to_regprocedure('public.request_withdrawal(numeric,text)') IS NOT NULL
     OR to_regprocedure('public.request_mobile_withdrawal(numeric,text,text)') IS NOT NULL
     OR to_regprocedure('public.create_mobile_add_fund_request(numeric,text,text,text)') IS NOT NULL
     OR to_regprocedure('public.admin_verify_add_fund(uuid)') IS NOT NULL
     OR to_regprocedure('public.admin_reject_add_fund(uuid)') IS NOT NULL
     OR to_regprocedure('public.admin_complete_withdrawal(uuid)') IS NOT NULL
     OR to_regprocedure('public.admin_adjust_balance(uuid,numeric,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'legacy non-idempotent financial RPC overload remains';
  END IF;
  SELECT count(*) INTO unbalanced
  FROM (SELECT entry_group_id FROM public.wallet_ledger_entries GROUP BY entry_group_id
        HAVING count(*)<>2 OR sum(debit)<>sum(credit) OR sum(debit)<=0) q;
  IF unbalanced<>0 THEN RAISE EXCEPTION '% unbalanced ledger groups',unbalanced; END IF;
  SELECT count(*) INTO missing_ledger
    FROM public.transactions t
   WHERE NOT EXISTS(SELECT 1 FROM public.wallet_ledger_entries l WHERE l.source_transaction_id=t.id);
  IF missing_ledger<>0 THEN RAISE EXCEPTION '% transactions have no ledger group',missing_ledger; END IF;
  SELECT count(*) INTO mismatches
    FROM public.profiles p
    LEFT JOIN (SELECT wallet_user_id,sum(credit-debit) total
                 FROM public.wallet_ledger_entries
                WHERE wallet_user_id IS NOT NULL GROUP BY wallet_user_id) l
      ON l.wallet_user_id=p.id
   WHERE p.balance<>COALESCE(l.total,0);
  IF mismatches<>0 THEN RAISE EXCEPTION '% wallet balances differ from ledger',mismatches; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE balance<0) THEN
    RAISE EXCEPTION 'negative wallet balance found';
  END IF;
  IF EXISTS(SELECT 1 FROM public.transactions WHERE idempotency_key IS NULL)
     OR EXISTS(SELECT 1 FROM public.add_fund_requests WHERE idempotency_key IS NULL)
     OR EXISTS(SELECT 1 FROM public.withdrawals WHERE idempotency_key IS NULL) THEN
    RAISE EXCEPTION 'a financial row has a NULL idempotency key';
  END IF;
  IF to_regclass('public.withdrawals_one_pending_request_uidx') IS NULL THEN
    RAISE EXCEPTION 'pending withdrawal duplicate guard index is missing';
  END IF;
  RAISE NOTICE 'PASS: grants, RPC permissions, ledger balance, immutability prerequisites, and wallet reconciliation';
END;
$phase3$;
