BEGIN;
CREATE OR REPLACE FUNCTION public.admin_reject_withdrawal(p_id uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE v public.withdrawals%ROWTYPE; BEGIN
 IF auth.uid() IS NULL OR NOT public.can('withdrawals') THEN RAISE EXCEPTION 'Not allowed'; END IF;
 IF COALESCE(trim(p_reason),'')='' THEN RAISE EXCEPTION 'A rejection reason is required'; END IF;
 SELECT * INTO v FROM public.withdrawals WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal request not found'; END IF;
 IF v.status='rejected' THEN RETURN; END IF;
 IF v.status<>'pending' THEN RAISE EXCEPTION 'Only pending withdrawals can be rejected'; END IF;
 PERFORM set_config('app.bypass_profile_protect','true',true);
 UPDATE public.profiles SET balance=balance+v.amount WHERE id=v."user";
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal owner profile not found'; END IF;
 UPDATE public.withdrawals SET status='rejected',reason=trim(p_reason),processed_at=now(),processed_by=auth.uid() WHERE id=p_id AND status='pending';
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id)
 VALUES(v."user",'withdraw_refund',v.amount,trim(p_reason),md5(v.id::text||':refund')::uuid,'withdrawal_refund',v.id);
END $$;
REVOKE ALL ON FUNCTION public.admin_reject_withdrawal(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_withdrawal(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.prevent_duplicate_add_fund_trx_id() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;