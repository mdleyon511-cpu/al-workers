BEGIN;
CREATE OR REPLACE FUNCTION public.create_usdt_add_fund_request(p_amount numeric,p_sender_address text,p_tx_hash text,p_idempotency_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE u uuid:=auth.uid(); v public.add_fund_requests%ROWTYPE; rid uuid; BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_idempotency_key IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,6)<>p_amount THEN RAISE EXCEPTION 'Enter a valid USDT amount (max 6 decimals) and request key'; END IF;
 IF trim(COALESCE(p_tx_hash,'')) !~* '^0x[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Enter a valid BNB Smart Chain transaction hash'; END IF;
 IF COALESCE(trim(p_sender_address),'')<>'' AND trim(p_sender_address) !~* '^0x[0-9a-f]{40}$' THEN RAISE EXCEPTION 'Enter a valid sender wallet address'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text||p_idempotency_key::text,0));
 SELECT * INTO v FROM public.add_fund_requests WHERE idempotency_key=p_idempotency_key FOR UPDATE;
 IF FOUND THEN IF v."user"=u AND v.amount=p_amount AND v.payment_method='usdt_bep20' AND lower(trim(v.tx_hash))=lower(trim(p_tx_hash)) THEN RETURN v.id; END IF; RAISE EXCEPTION 'Request key already used for different deposit details'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('deposit:'||lower(trim(p_tx_hash)),0));
 IF EXISTS(SELECT 1 FROM public.add_fund_requests WHERE lower(trim(tx_hash))=lower(trim(p_tx_hash))) THEN RAISE EXCEPTION 'This blockchain transaction hash has already been submitted'; END IF;
 INSERT INTO public.add_fund_requests(id,"user",amount,sender_address,tx_hash,payment_method,status,created_at,idempotency_key)
 VALUES(gen_random_uuid(),u,p_amount,COALESCE(trim(p_sender_address),''),lower(trim(p_tx_hash)),'usdt_bep20','pending',now(),p_idempotency_key) RETURNING id INTO rid;
 RETURN rid;
END $$;
DROP FUNCTION IF EXISTS public.create_mobile_add_fund_request(numeric,text,text,text);
CREATE OR REPLACE FUNCTION public.create_mobile_add_fund_request(p_amount numeric,p_payment_method text,p_sender_phone text,p_tx_hash text,p_idempotency_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE u uuid:=auth.uid(); rate numeric; enabled text; payment_no text; bdt numeric(14,2); rid uuid; v public.add_fund_requests%ROWTYPE; BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_idempotency_key IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,6)<>p_amount THEN RAISE EXCEPTION 'Enter a valid USDT amount (max 6 decimals) and request key'; END IF;
 IF p_payment_method NOT IN ('bkash','nagad') THEN RAISE EXCEPTION 'Unsupported local payment method'; END IF;
 IF regexp_replace(trim(COALESCE(p_sender_phone,'')),'[ -]','','g') !~ '^([+]?[ ]?8801[3-9][0-9]{8}|01[3-9][0-9]{8})$' THEN RAISE EXCEPTION 'Enter a valid Bangladesh sender mobile number'; END IF;
 IF trim(COALESCE(p_tx_hash,''))='' THEN RAISE EXCEPTION 'Transaction ID is required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text||p_idempotency_key::text,0));
 SELECT * INTO v FROM public.add_fund_requests WHERE idempotency_key=p_idempotency_key FOR UPDATE;
 IF FOUND THEN IF v."user"=u AND v.amount=p_amount AND v.payment_method=p_payment_method AND lower(trim(v.tx_hash))=lower(trim(p_tx_hash)) AND v.sender_phone=trim(p_sender_phone) THEN RETURN v.id; END IF; RAISE EXCEPTION 'Request key already used for different deposit details'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('deposit:'||lower(trim(p_tx_hash)),0));
 IF EXISTS(SELECT 1 FROM public.add_fund_requests WHERE lower(trim(tx_hash))=lower(trim(p_tx_hash))) THEN RAISE EXCEPTION 'This transaction ID has already been submitted'; END IF;
 SELECT value::numeric INTO rate FROM public.settings WHERE key='usdt_bdt_rate'; SELECT value INTO enabled FROM public.settings WHERE key=p_payment_method||'_enabled'; SELECT value INTO payment_no FROM public.settings WHERE key=p_payment_method||'_number';
 IF rate IS NULL OR rate<=0 THEN RAISE EXCEPTION 'Payment exchange rate is unavailable'; END IF;
 IF COALESCE(enabled,'false')<>'true' OR COALESCE(trim(payment_no),'')='' THEN RAISE EXCEPTION 'This payment method is not available'; END IF;
 bdt:=round(p_amount*rate,2);
 INSERT INTO public.add_fund_requests(id,"user",amount,sender_address,tx_hash,payment_method,bdt_amount,sender_phone,status,created_at,idempotency_key)
 VALUES(gen_random_uuid(),u,p_amount,'',trim(p_tx_hash),p_payment_method,bdt,trim(p_sender_phone),'pending',now(),p_idempotency_key) RETURNING id INTO rid;
 RETURN rid;
END $$;
DROP FUNCTION IF EXISTS public.request_withdrawal(numeric,text);
CREATE OR REPLACE FUNCTION public.request_withdrawal(p_amount numeric,p_address text,p_idempotency_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE u uuid:=auth.uid(); bal numeric; st text; v public.withdrawals%ROWTYPE; rid uuid; BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_idempotency_key IS NULL OR p_amount IS NULL OR p_amount<2 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,6)<>p_amount THEN RAISE EXCEPTION 'Minimum withdrawal is 2 USDT; max 6 decimals'; END IF;
 IF trim(COALESCE(p_address,'')) !~* '^0x[0-9a-f]{40}$' THEN RAISE EXCEPTION 'Enter a valid BNB Smart Chain wallet address'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text||p_idempotency_key::text,0));
 SELECT * INTO v FROM public.withdrawals WHERE idempotency_key=p_idempotency_key FOR UPDATE;
 IF FOUND THEN IF v."user"=u AND v.amount=p_amount AND v.payment_method='usdt_bep20' AND lower(trim(v.address))=lower(trim(p_address)) THEN RETURN v.id; END IF; RAISE EXCEPTION 'Request key already used for different withdrawal details'; END IF;
 SELECT balance,status INTO bal,st FROM public.profiles WHERE id=u FOR UPDATE;
 IF bal IS NULL THEN RAISE EXCEPTION 'Profile not found'; END IF; IF st<>'active' THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 SELECT * INTO v FROM public.withdrawals WHERE "user"=u AND amount=p_amount AND payment_method='usdt_bep20' AND status='pending' AND lower(trim(address))=lower(trim(p_address)) ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF FOUND THEN RETURN v.id; END IF; IF bal<p_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 PERFORM set_config('app.bypass_profile_protect','true',true); UPDATE public.profiles SET balance=balance-p_amount WHERE id=u AND balance>=p_amount;
 IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 INSERT INTO public.withdrawals(id,"user",amount,address,payment_method,status,created_at,idempotency_key) VALUES(gen_random_uuid(),u,p_amount,trim(p_address),'usdt_bep20','pending',now(),p_idempotency_key) RETURNING id INTO rid;
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id) VALUES(u,'withdraw',-p_amount,trim(p_address),p_idempotency_key,'withdrawal',rid);
 RETURN rid;
END $$;
DROP FUNCTION IF EXISTS public.request_mobile_withdrawal(numeric,text,text);
CREATE OR REPLACE FUNCTION public.request_mobile_withdrawal(p_amount numeric,p_payment_method text,p_receiver_phone text,p_idempotency_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE u uuid:=auth.uid(); bal numeric; st text; rate numeric; enabled text; payment_no text; bdt numeric(14,2); v public.withdrawals%ROWTYPE; rid uuid; phone text; BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_idempotency_key IS NULL OR p_amount IS NULL OR p_amount<2 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,6)<>p_amount THEN RAISE EXCEPTION 'Minimum withdrawal is 2 USDT; max 6 decimals'; END IF;
 IF p_payment_method NOT IN ('bkash','nagad') THEN RAISE EXCEPTION 'Unsupported local payment method'; END IF;
 phone:=regexp_replace(trim(COALESCE(p_receiver_phone,'')),'[ -]','','g');
 IF phone !~ '^([+]?[ ]?8801[3-9][0-9]{8}|01[3-9][0-9]{8})$' THEN RAISE EXCEPTION 'Enter a valid Bangladesh receiver mobile number'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text||p_idempotency_key::text,0));
 SELECT * INTO v FROM public.withdrawals WHERE idempotency_key=p_idempotency_key FOR UPDATE;
 IF FOUND THEN IF v."user"=u AND v.amount=p_amount AND v.payment_method=p_payment_method AND v.receiver_phone=trim(p_receiver_phone) THEN RETURN v.id; END IF; RAISE EXCEPTION 'Request key already used for different withdrawal details'; END IF;
 SELECT balance,status INTO bal,st FROM public.profiles WHERE id=u FOR UPDATE;
 IF bal IS NULL THEN RAISE EXCEPTION 'Profile not found'; END IF; IF st<>'active' THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 SELECT * INTO v FROM public.withdrawals WHERE "user"=u AND amount=p_amount AND payment_method=p_payment_method AND status='pending' AND lower(trim(COALESCE(NULLIF(receiver_phone,''),address)))=lower(trim(p_receiver_phone)) ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF FOUND THEN RETURN v.id; END IF; IF bal<p_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 SELECT value::numeric INTO rate FROM public.settings WHERE key='usdt_bdt_rate'; SELECT value INTO enabled FROM public.settings WHERE key=p_payment_method||'_enabled'; SELECT value INTO payment_no FROM public.settings WHERE key=p_payment_method||'_number';
 IF rate IS NULL OR rate<=0 THEN RAISE EXCEPTION 'Payment exchange rate is unavailable'; END IF; IF COALESCE(enabled,'false')<>'true' OR COALESCE(trim(payment_no),'')='' THEN RAISE EXCEPTION 'This payment method is not available'; END IF;
 bdt:=round(p_amount*rate,2);
 PERFORM set_config('app.bypass_profile_protect','true',true); UPDATE public.profiles SET balance=balance-p_amount WHERE id=u AND balance>=p_amount;
 IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
 INSERT INTO public.withdrawals(id,"user",amount,address,payment_method,bdt_amount,receiver_phone,status,created_at,idempotency_key)
 VALUES(gen_random_uuid(),u,p_amount,trim(p_receiver_phone),p_payment_method,bdt,trim(p_receiver_phone),'pending',now(),p_idempotency_key) RETURNING id INTO rid;
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id)
 VALUES(u,'withdraw',-p_amount,'Withdraw via '||p_payment_method||' to '||trim(p_receiver_phone)||' (BDT '||bdt::text||')',p_idempotency_key,'withdrawal',rid);
 RETURN rid;
END $$;
DROP FUNCTION IF EXISTS public.admin_verify_add_fund(uuid);
DROP FUNCTION IF EXISTS public.admin_verify_add_fund(uuid,text);
CREATE OR REPLACE FUNCTION public.admin_verify_add_fund(p_id uuid,p_review_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE v public.add_fund_requests%ROWTYPE; BEGIN
 IF auth.uid() IS NULL OR NOT public.can('add_fund') THEN RAISE EXCEPTION 'Not allowed'; END IF;
 SELECT * INTO v FROM public.add_fund_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found'; END IF; IF v.status='verified' THEN RETURN; END IF; IF v.status<>'pending' OR v.amount<=0 THEN RAISE EXCEPTION 'Only valid pending deposits can be verified'; END IF;
 PERFORM set_config('app.bypass_profile_protect','true',true); UPDATE public.profiles SET balance=balance+v.amount WHERE id=v."user"; IF NOT FOUND THEN RAISE EXCEPTION 'Deposit owner profile not found'; END IF;
 UPDATE public.add_fund_requests SET status='verified',reviewed_at=now(),reviewed_by=auth.uid(),review_reason=trim(COALESCE(p_review_note,'')) WHERE id=p_id AND status='pending';
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id) VALUES(v."user",'add_fund',v.amount,v.tx_hash,v.id,'deposit',v.id);
END $$;
DROP FUNCTION IF EXISTS public.admin_reject_add_fund(uuid);
DROP FUNCTION IF EXISTS public.admin_reject_add_fund(uuid,text);
CREATE OR REPLACE FUNCTION public.admin_reject_add_fund(p_id uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE v public.add_fund_requests%ROWTYPE; BEGIN
 IF auth.uid() IS NULL OR NOT public.can('add_fund') THEN RAISE EXCEPTION 'Not allowed'; END IF; IF trim(COALESCE(p_reason,''))='' THEN RAISE EXCEPTION 'A rejection reason is required'; END IF;
 SELECT * INTO v FROM public.add_fund_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found'; END IF; IF v.status='rejected' THEN RETURN; END IF; IF v.status<>'pending' THEN RAISE EXCEPTION 'Only pending deposits can be rejected'; END IF;
 UPDATE public.add_fund_requests SET status='rejected',reviewed_at=now(),reviewed_by=auth.uid(),review_reason=trim(p_reason) WHERE id=p_id AND status='pending';
END $$;
CREATE OR REPLACE FUNCTION public.admin_reject_withdrawal(p_id uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE v public.withdrawals%ROWTYPE; BEGIN
 IF auth.uid() IS NULL OR NOT public.can('withdrawals') THEN RAISE EXCEPTION 'Not allowed'; END IF; IF trim(COALESCE(p_reason,''))='' THEN RAISE EXCEPTION 'A rejection reason is required'; END IF;
 SELECT * INTO v FROM public.withdrawals WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal request not found'; END IF; IF v.status='rejected' THEN RETURN; END IF; IF v.status<>'pending' THEN RAISE EXCEPTION 'Only pending withdrawals can be rejected'; END IF;
 PERFORM set_config('app.bypass_profile_protect','true',true); UPDATE public.profiles SET balance=balance+v.amount WHERE id=v."user"; IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal owner profile not found'; END IF;
 UPDATE public.withdrawals SET status='rejected',reason=trim(p_reason),processed_at=now(),processed_by=auth.uid() WHERE id=p_id AND status='pending';
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id) VALUES(v."user",'withdraw_refund',v.amount,trim(p_reason),md5(v.id::text||':refund')::uuid,'withdrawal_refund',v.id);
END $$;
DROP FUNCTION IF EXISTS public.admin_complete_withdrawal(uuid);
DROP FUNCTION IF EXISTS public.admin_complete_withdrawal(uuid,text);
CREATE OR REPLACE FUNCTION public.admin_complete_withdrawal(p_id uuid,p_payment_reference text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE v public.withdrawals%ROWTYPE; ref text:=trim(COALESCE(p_payment_reference,'')); BEGIN
 IF auth.uid() IS NULL OR NOT public.can('withdrawals') THEN RAISE EXCEPTION 'Not allowed'; END IF; IF ref='' THEN RAISE EXCEPTION 'An actual payment reference is required'; END IF;
 SELECT * INTO v FROM public.withdrawals WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal request not found'; END IF; IF v.status='complete' THEN IF lower(COALESCE(v.payment_reference,''))=lower(ref) THEN RETURN; END IF; RAISE EXCEPTION 'This withdrawal was already completed with a different payment reference'; END IF; IF v.status<>'pending' THEN RAISE EXCEPTION 'Only pending withdrawals can be completed'; END IF;
 IF v.payment_method='usdt_bep20' AND ref !~* '^0x[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Enter the actual BNB Smart Chain transaction hash'; END IF;
 UPDATE public.withdrawals SET status='complete',payment_reference=ref,processed_at=now(),processed_by=auth.uid() WHERE id=p_id AND status='pending';
END $$;
DROP FUNCTION IF EXISTS public.admin_adjust_balance(uuid,numeric,text);
DROP FUNCTION IF EXISTS public.admin_adjust_balance(uuid,numeric,text,uuid);
CREATE OR REPLACE FUNCTION public.admin_adjust_balance(p_user uuid,p_amount numeric,p_note text,p_idempotency_key uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ DECLARE b numeric; t public.transactions%ROWTYPE; BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Only the super admin can adjust balances'; END IF;
 IF p_idempotency_key IS NULL OR p_amount IS NULL OR p_amount=0 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,6)<>p_amount OR trim(COALESCE(p_note,''))='' THEN RAISE EXCEPTION 'Valid amount, request key and audit note are required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('adjust:'||p_idempotency_key::text,0)); SELECT * INTO t FROM public.transactions WHERE idempotency_key=p_idempotency_key FOR UPDATE;
 IF FOUND THEN IF t."user"=p_user AND t.type='admin_adjust' AND t.amount=p_amount AND t.note='Admin: '||trim(p_note) THEN RETURN; END IF; RAISE EXCEPTION 'Adjustment key already used for different details'; END IF;
 SELECT balance INTO b FROM public.profiles WHERE id=p_user FOR UPDATE; IF b IS NULL THEN RAISE EXCEPTION 'User not found'; END IF; IF b+p_amount<0 THEN RAISE EXCEPTION 'Balance cannot go negative'; END IF;
 PERFORM set_config('app.bypass_profile_protect','true',true); UPDATE public.profiles SET balance=balance+p_amount WHERE id=p_user;
 INSERT INTO public.transactions("user",type,amount,note,idempotency_key,reference_type,reference_id) VALUES(p_user,'admin_adjust',p_amount,'Admin: '||trim(p_note),p_idempotency_key,'admin_adjustment',p_user);
END $$;
CREATE OR REPLACE FUNCTION public.admin_update_payment_config(p_usdt_bdt_rate numeric,p_bkash_number text,p_nagad_number text,p_bkash_enabled boolean,p_nagad_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT (public.is_admin() OR public.can('add_fund') OR public.can('withdrawals')) THEN RAISE EXCEPTION 'Not allowed'; END IF;
 IF p_usdt_bdt_rate IS NULL OR p_usdt_bdt_rate<=0 OR p_usdt_bdt_rate::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'USDT to BDT rate must be positive'; END IF;
 IF COALESCE(p_bkash_enabled,false) AND regexp_replace(trim(COALESCE(p_bkash_number,'')),'[ -]','','g') !~ '^([+]?[ ]?8801[3-9][0-9]{8}|01[3-9][0-9]{8})$' THEN RAISE EXCEPTION 'Valid bKash receiver number required before enabling'; END IF;
 IF COALESCE(p_nagad_enabled,false) AND regexp_replace(trim(COALESCE(p_nagad_number,'')),'[ -]','','g') !~ '^([+]?[ ]?8801[3-9][0-9]{8}|01[3-9][0-9]{8})$' THEN RAISE EXCEPTION 'Valid Nagad receiver number required before enabling'; END IF;
 INSERT INTO public.settings(key,value) VALUES('usdt_bdt_rate',p_usdt_bdt_rate::text),('bkash_number',trim(COALESCE(p_bkash_number,''))),('nagad_number',trim(COALESCE(p_nagad_number,''))),('bkash_enabled',COALESCE(p_bkash_enabled,false)::text),('nagad_enabled',COALESCE(p_nagad_enabled,false)::text) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value;
END $$;
REVOKE ALL ON FUNCTION public.create_usdt_add_fund_request(numeric,text,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.create_mobile_add_fund_request(numeric,text,text,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.request_withdrawal(numeric,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.request_mobile_withdrawal(numeric,text,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_verify_add_fund(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_reject_add_fund(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_reject_withdrawal(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_complete_withdrawal(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_adjust_balance(uuid,numeric,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_update_payment_config(numeric,text,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_usdt_add_fund_request(numeric,text,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_mobile_add_fund_request(numeric,text,text,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_withdrawal(numeric,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_mobile_withdrawal(numeric,text,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_add_fund(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_add_fund(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_withdrawal(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_complete_withdrawal(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_balance(uuid,numeric,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_payment_config(numeric,text,text,boolean,boolean) TO authenticated;
COMMIT;