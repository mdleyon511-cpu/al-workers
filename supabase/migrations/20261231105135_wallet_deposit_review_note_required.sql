BEGIN;
CREATE OR REPLACE FUNCTION public.admin_verify_add_fund(p_id uuid,p_review_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
 v_request public.add_fund_requests%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can('add_fund') THEN RAISE EXCEPTION 'Not allowed'; END IF;
 IF COALESCE(trim(p_review_note),'')='' THEN RAISE EXCEPTION 'A manual deposit verification note is required'; END IF;
 SELECT * INTO v_request FROM public.add_fund_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found'; END IF;
 IF v_request.status='verified' THEN RETURN; END IF;
 IF v_request.status<>'pending' OR v_request.amount IS NULL OR v_request.amount<=0 THEN RAISE EXCEPTION 'Only valid pending deposits can be verified'; END IF;
 PERFORM set_config('app.bypass_profile_protect','true',true);
 UPDATE public.profiles SET balance=balance+v_request.amount WHERE id=v_request."user";
 IF NOT FOUND THEN RAISE EXCEPTION 'Deposit owner profile not found'; END IF;
 UPDATE public.add_fund_requests SET status='verified',reviewed_at=now(),reviewed_by=auth.uid(),review_reason=trim(p_review_note) WHERE id=p_id AND status='pending';
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id) VALUES(v_request."user",'add_fund',v_request.amount,v_request.tx_hash,v_request.id,'deposit',v_request.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_verify_add_fund(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_add_fund(uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;