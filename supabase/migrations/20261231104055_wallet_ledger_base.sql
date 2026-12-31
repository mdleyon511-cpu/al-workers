BEGIN;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS idempotency_key uuid, ADD COLUMN IF NOT EXISTS reference_type text, ADD COLUMN IF NOT EXISTS reference_id uuid;
ALTER TABLE public.add_fund_requests ADD COLUMN IF NOT EXISTS idempotency_key uuid, ADD COLUMN IF NOT EXISTS reviewed_at timestamptz, ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id), ADD COLUMN IF NOT EXISTS review_reason text NOT NULL DEFAULT '';
ALTER TABLE public.withdrawals ADD COLUMN IF NOT EXISTS idempotency_key uuid, ADD COLUMN IF NOT EXISTS payment_reference text, ADD COLUMN IF NOT EXISTS processed_at timestamptz, ADD COLUMN IF NOT EXISTS processed_by uuid REFERENCES auth.users(id);
DROP TRIGGER IF EXISTS transactions_immutable ON public.transactions;
UPDATE public.transactions SET idempotency_key=COALESCE(idempotency_key,id), reference_type=COALESCE(NULLIF(reference_type,''),CASE type WHEN 'add_fund' THEN 'deposit' WHEN 'withdraw' THEN 'withdrawal' WHEN 'withdraw_refund' THEN 'withdrawal_refund' WHEN 'task_post' THEN 'task_post' WHEN 'task_earning' THEN 'task_submission_reward' WHEN 'task_cancel_refund' THEN 'task_cancel_refund' WHEN 'site_fee' THEN 'platform_fee' WHEN 'welcome_bonus' THEN 'welcome_bonus' WHEN 'referral_bonus' THEN 'referral_bonus' WHEN 'admin_adjust' THEN 'admin_adjustment' ELSE 'legacy_transaction' END), reference_id=COALESCE(reference_id,id) WHERE idempotency_key IS NULL OR reference_type IS NULL OR reference_id IS NULL;
UPDATE public.add_fund_requests SET idempotency_key=id WHERE idempotency_key IS NULL;
UPDATE public.withdrawals SET idempotency_key=id WHERE idempotency_key IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_idempotency_key_uidx ON public.transactions(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS add_fund_requests_idempotency_key_uidx ON public.add_fund_requests(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_idempotency_key_uidx ON public.withdrawals(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS add_fund_requests_tx_hash_unique_idx ON public.add_fund_requests(lower(trim(tx_hash))) WHERE NULLIF(trim(tx_hash),'') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_payment_reference_unique_idx ON public.withdrawals(payment_method,lower(trim(payment_reference))) WHERE NULLIF(trim(payment_reference),'') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_one_pending_request_uidx ON public.withdrawals("user",amount,payment_method,lower(trim(COALESCE(NULLIF(receiver_phone,''),address)))) WHERE status='pending';
CREATE INDEX IF NOT EXISTS withdrawals_user_created_at_idx ON public.withdrawals("user",created_at DESC);
CREATE INDEX IF NOT EXISTS add_fund_requests_user_created_at_idx ON public.add_fund_requests("user",created_at DESC);
CREATE TABLE IF NOT EXISTS public.wallet_ledger_entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_group_id uuid NOT NULL,
 source_transaction_id uuid NOT NULL REFERENCES public.transactions(id) ON DELETE RESTRICT,
 line_no smallint NOT NULL CHECK(line_no IN (1,2)), wallet_user_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
 account_code text NOT NULL, currency text NOT NULL DEFAULT 'USDT' CHECK(currency='USDT'),
 debit numeric(30,6) NOT NULL DEFAULT 0 CHECK(debit>=0), credit numeric(30,6) NOT NULL DEFAULT 0 CHECK(credit>=0),
 reference_type text NOT NULL, reference_id uuid, idempotency_key text NOT NULL UNIQUE,
 description text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), created_by uuid REFERENCES auth.users(id),
 UNIQUE(source_transaction_id,line_no), UNIQUE(entry_group_id,line_no),
 CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0))
);
ALTER TABLE public.wallet_ledger_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_ledger_entries FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE public.wallet_ledger_entries TO authenticated;
DROP POLICY IF EXISTS "wallet ledger read own or authorized admins" ON public.wallet_ledger_entries;
CREATE POLICY "wallet ledger read own or authorized admins" ON public.wallet_ledger_entries FOR SELECT TO authenticated
USING(wallet_user_id=(SELECT auth.uid()) OR public.is_admin() OR public.can('add_fund') OR public.can('withdrawals') OR public.can('audit_logs'));
CREATE INDEX IF NOT EXISTS wallet_ledger_entries_user_created_idx ON public.wallet_ledger_entries(wallet_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_ledger_entries_group_idx ON public.wallet_ledger_entries(entry_group_id);
CREATE OR REPLACE FUNCTION public.wallet_ledger_build_for_transaction(p_transaction_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE t public.transactions%ROWTYPE; da text; ca text; amount_value numeric(30,6); ref_type text; ref_id uuid; debit_user uuid; credit_user uuid;
BEGIN
 SELECT * INTO t FROM public.transactions WHERE id=p_transaction_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ledger source transaction not found'; END IF;
 IF EXISTS(SELECT 1 FROM public.wallet_ledger_entries WHERE source_transaction_id=t.id) THEN RETURN; END IF;
 IF t.amount IS NULL OR t.amount=0 OR t.amount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid financial transaction amount'; END IF;
 amount_value:=abs(t.amount)::numeric(30,6); ref_type:=COALESCE(NULLIF(t.reference_type,''),'legacy_transaction'); ref_id:=COALESCE(t.reference_id,t.id);
 CASE t.type
  WHEN 'site_fee' THEN IF t."user" IS NOT NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid platform fee transaction'; END IF; da:='liability:task_escrow'; ca:='income:platform_fee';
  WHEN 'add_fund' THEN IF t."user" IS NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid deposit transaction'; END IF; da:='asset:deposit_clearing'; ca:='liability:user_wallet';
  WHEN 'task_earning' THEN IF t."user" IS NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid task earning'; END IF; da:='liability:task_escrow'; ca:='liability:user_wallet';
  WHEN 'task_post' THEN IF t."user" IS NULL OR t.amount>=0 THEN RAISE EXCEPTION 'Invalid task post debit'; END IF; da:='liability:user_wallet'; ca:='liability:task_escrow';
  WHEN 'withdraw' THEN IF t."user" IS NULL OR t.amount>=0 THEN RAISE EXCEPTION 'Invalid withdrawal debit'; END IF; da:='liability:user_wallet'; ca:='liability:withdrawal_payable';
  WHEN 'withdraw_refund' THEN IF t."user" IS NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid withdrawal refund'; END IF; da:='liability:withdrawal_payable'; ca:='liability:user_wallet';
  WHEN 'welcome_bonus' THEN IF t."user" IS NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid welcome bonus'; END IF; da:='expense:welcome_bonus'; ca:='liability:user_wallet';
  WHEN 'referral_bonus' THEN IF t."user" IS NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid referral bonus'; END IF; da:='expense:referral_bonus'; ca:='liability:user_wallet';
  WHEN 'task_cancel_refund' THEN IF t."user" IS NULL OR t.amount<=0 THEN RAISE EXCEPTION 'Invalid task cancellation refund'; END IF; da:='liability:task_escrow'; ca:='liability:user_wallet';
  WHEN 'admin_adjust' THEN IF t."user" IS NULL THEN RAISE EXCEPTION 'Invalid admin adjustment'; END IF; IF t.amount>0 THEN da:='expense:admin_adjustment'; ca:='liability:user_wallet'; ELSE da:='liability:user_wallet'; ca:='recovery:admin_adjustment'; END IF;
  ELSE RAISE EXCEPTION 'Unsupported transaction type for wallet ledger: %',t.type;
 END CASE;
 debit_user:=CASE WHEN da='liability:user_wallet' THEN t."user" ELSE NULL END;
 credit_user:=CASE WHEN ca='liability:user_wallet' THEN t."user" ELSE NULL END;
 INSERT INTO public.wallet_ledger_entries(entry_group_id,source_transaction_id,line_no,wallet_user_id,account_code,currency,debit,credit,reference_type,reference_id,idempotency_key,description,created_at,created_by)
 VALUES(t.id,t.id,1,debit_user,da,'USDT',amount_value,0,ref_type,ref_id,t.id::text||':1',COALESCE(t.note,''),t.created_at,COALESCE((SELECT auth.uid()),t."user")),
       (t.id,t.id,2,credit_user,ca,'USDT',0,amount_value,ref_type,ref_id,t.id::text||':2',COALESCE(t.note,''),t.created_at,COALESCE((SELECT auth.uid()),t."user"));
END $$;
REVOKE ALL ON FUNCTION public.wallet_ledger_build_for_transaction(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.wallet_ledger_after_transaction_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN PERFORM public.wallet_ledger_build_for_transaction(NEW.id); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.wallet_ledger_after_transaction_insert() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.wallet_ledger_prevent_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $$ BEGIN RAISE EXCEPTION 'Wallet ledger entries are immutable; use a reversal or adjustment'; END $$;
REVOKE ALL ON FUNCTION public.wallet_ledger_prevent_mutation() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.wallet_ledger_assert_balanced()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE n integer; d numeric; c numeric; BEGIN
 SELECT count(*)::int,COALESCE(sum(debit),0),COALESCE(sum(credit),0) INTO n,d,c FROM public.wallet_ledger_entries WHERE entry_group_id=NEW.entry_group_id;
 IF n<>2 OR d<>c OR d<=0 THEN RAISE EXCEPTION 'Unbalanced wallet ledger group %',NEW.entry_group_id; END IF; RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.wallet_ledger_assert_balanced() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.transactions_set_financial_metadata()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $$ BEGIN
 NEW.id:=COALESCE(NEW.id,gen_random_uuid()); NEW.created_at:=COALESCE(NEW.created_at,now()); NEW.idempotency_key:=COALESCE(NEW.idempotency_key,NEW.id);
 IF NEW.reference_type IS NULL OR NEW.reference_type='' THEN NEW.reference_type:=CASE NEW.type WHEN 'add_fund' THEN 'deposit' WHEN 'withdraw' THEN 'withdrawal' WHEN 'withdraw_refund' THEN 'withdrawal_refund' WHEN 'task_post' THEN 'task_post' WHEN 'task_earning' THEN 'task_submission_reward' WHEN 'task_cancel_refund' THEN 'task_cancel_refund' WHEN 'site_fee' THEN 'platform_fee' WHEN 'welcome_bonus' THEN 'welcome_bonus' WHEN 'referral_bonus' THEN 'referral_bonus' WHEN 'admin_adjust' THEN 'admin_adjustment' ELSE 'legacy_transaction' END; END IF;
 NEW.reference_id:=COALESCE(NEW.reference_id,NEW.id); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.transactions_set_financial_metadata() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.transactions_prevent_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $$ BEGIN RAISE EXCEPTION 'Financial transaction history is immutable; use a reversal or adjustment'; END $$;
REVOKE ALL ON FUNCTION public.transactions_prevent_mutation() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS transactions_set_financial_metadata ON public.transactions;
CREATE TRIGGER transactions_set_financial_metadata BEFORE INSERT ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.transactions_set_financial_metadata();
DROP TRIGGER IF EXISTS transactions_create_wallet_ledger_entries ON public.transactions;
CREATE TRIGGER transactions_create_wallet_ledger_entries AFTER INSERT ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.wallet_ledger_after_transaction_insert();
DROP TRIGGER IF EXISTS wallet_ledger_entries_immutable ON public.wallet_ledger_entries;
CREATE TRIGGER wallet_ledger_entries_immutable BEFORE UPDATE OR DELETE ON public.wallet_ledger_entries FOR EACH ROW EXECUTE FUNCTION public.wallet_ledger_prevent_mutation();
DROP TRIGGER IF EXISTS wallet_ledger_entries_balanced ON public.wallet_ledger_entries;
CREATE CONSTRAINT TRIGGER wallet_ledger_entries_balanced AFTER INSERT ON public.wallet_ledger_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.wallet_ledger_assert_balanced();
DROP TRIGGER IF EXISTS transactions_immutable ON public.transactions;
CREATE TRIGGER transactions_immutable BEFORE UPDATE OR DELETE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.transactions_prevent_mutation();
DO $$ DECLARE r record; BEGIN FOR r IN SELECT id FROM public.transactions ORDER BY created_at,id LOOP PERFORM public.wallet_ledger_build_for_transaction(r.id); END LOOP; END $$;
NOTIFY pgrst,'reload schema';
COMMIT;