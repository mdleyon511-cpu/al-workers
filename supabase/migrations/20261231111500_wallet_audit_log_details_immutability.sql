BEGIN;
-- Record full before/after financial context for admin review actions.
CREATE OR REPLACE FUNCTION public.capture_admin_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid(); v_before jsonb; v_after jsonb; v_action text; v_entity_id text;
 v_metadata jsonb:='{}'::jsonb; v_owner uuid; v_key text;
BEGIN
 IF v_actor IS NULL THEN IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END IF;
 IF TG_OP IN ('UPDATE','DELETE') THEN v_before:=to_jsonb(OLD); END IF;
 IF TG_OP IN ('INSERT','UPDATE') THEN v_after:=to_jsonb(NEW); END IF;
 CASE TG_TABLE_NAME
 WHEN 'profiles' THEN
  v_entity_id:=COALESCE(v_after->>'id',v_before->>'id');
  IF TG_OP='UPDATE' AND v_entity_id IS DISTINCT FROM v_actor::text AND (public.is_admin() OR public.can('users')) THEN
   IF v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN v_action:='profile.status_changed'; v_metadata:=jsonb_build_object('from',v_before->>'status','to',v_after->>'status');
   ELSIF v_before->>'balance' IS DISTINCT FROM v_after->>'balance' THEN
    v_action:='profile.balance_changed';
    v_metadata:=jsonb_build_object('previous_balance',(v_before->>'balance')::numeric,'new_balance',(v_after->>'balance')::numeric,'amount_delta',((v_after->>'balance')::numeric-(v_before->>'balance')::numeric),'currency','USDT');
   ELSIF v_before->'admin_permissions' IS DISTINCT FROM v_after->'admin_permissions' THEN v_action:='profile.permissions_changed'; v_metadata:=jsonb_build_object('previous_permissions',v_before->'admin_permissions','new_permissions',v_after->'admin_permissions');
   ELSIF v_before->>'is_admin' IS DISTINCT FROM v_after->>'is_admin' THEN v_action:='profile.admin_role_changed'; v_metadata:=jsonb_build_object('previous_is_admin',v_before->>'is_admin','new_is_admin',v_after->>'is_admin');
   END IF;
  END IF;
 WHEN 'withdrawals' THEN
  v_entity_id:=v_after->>'id';
  IF TG_OP='UPDATE' AND v_before->>'status' IS DISTINCT FROM v_after->>'status' AND public.can('withdrawals') AND (v_after->>'user')::uuid<>v_actor THEN
   v_action:=CASE WHEN v_after->>'status'='complete' THEN 'withdrawal.completed' WHEN v_after->>'status'='rejected' THEN 'withdrawal.rejected' ELSE 'withdrawal.status_changed' END;
   v_metadata:=jsonb_build_object('from',v_before->>'status','to',v_after->>'status','amount',(v_after->>'amount')::numeric,'currency','USDT','payment_method',v_after->>'payment_method','payment_reference',v_after->>'payment_reference','reason',v_after->>'reason','processed_by',v_after->>'processed_by');
  END IF;
 WHEN 'add_fund_requests' THEN
  v_entity_id:=v_after->>'id';
  IF TG_OP='UPDATE' AND v_before->>'status' IS DISTINCT FROM v_after->>'status' AND public.can('add_fund') AND (v_after->>'user')::uuid<>v_actor THEN
   v_action:=CASE WHEN v_after->>'status'='verified' THEN 'deposit.credited' WHEN v_after->>'status'='rejected' THEN 'deposit.rejected' ELSE 'deposit.status_changed' END;
   v_metadata:=jsonb_build_object('from',v_before->>'status','to',v_after->>'status','amount',(v_after->>'amount')::numeric,'currency','USDT','payment_method',v_after->>'payment_method','transaction_reference',v_after->>'tx_hash','reason',v_after->>'review_reason','reviewed_by',v_after->>'reviewed_by');
  END IF;
 WHEN 'tasks' THEN
  v_entity_id:=v_after->>'id';
  IF TG_OP='UPDATE' AND v_before->>'status' IS DISTINCT FROM v_after->>'status' AND public.can('tasks') AND (v_after->>'poster')::uuid<>v_actor THEN v_action:='task.status_changed'; v_metadata:=jsonb_build_object('from',v_before->>'status','to',v_after->>'status'); END IF;
 WHEN 'submissions' THEN
  v_entity_id:=v_after->>'id';
  IF TG_OP='UPDATE' AND v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
   SELECT poster INTO v_owner FROM public.tasks WHERE id=(v_after->>'task_id')::uuid;
   IF v_owner IS DISTINCT FROM v_actor AND public.can('tasks') THEN v_action:='submission.reviewed'; v_metadata:=jsonb_build_object('from',v_before->>'status','to',v_after->>'status'); END IF;
  END IF;
 WHEN 'support_tickets' THEN
  v_entity_id:=v_after->>'id';
  IF TG_OP='UPDATE' AND v_before->>'status' IS DISTINCT FROM v_after->>'status' AND public.can('support') AND (v_after->>'user')::uuid<>v_actor THEN v_action:='support.status_changed'; v_metadata:=jsonb_build_object('from',v_before->>'status','to',v_after->>'status'); END IF;
 WHEN 'support_replies' THEN
  v_entity_id:=v_after->>'ticket_id';
  IF TG_OP='INSERT' AND COALESCE((v_after->>'from_admin')::boolean,false) AND public.can('support') THEN v_action:='support.reply_sent'; v_metadata:=jsonb_build_object('reply_created',true); END IF;
 WHEN 'announcements' THEN
  v_entity_id:=COALESCE(v_after->>'id',v_before->>'id');
  IF public.can('announcements') THEN
   IF TG_OP='INSERT' THEN v_action:='announcement.created';
   ELSIF TG_OP='UPDATE' AND v_before->>'message' IS DISTINCT FROM v_after->>'message' THEN v_action:='announcement.edited';
   ELSIF TG_OP='DELETE' THEN v_action:='announcement.deleted'; END IF;
  END IF;
 WHEN 'settings' THEN
  v_key:=COALESCE(v_after->>'key',v_before->>'key'); v_entity_id:=v_key;
  IF public.is_admin() OR public.can('platform_settings') OR public.can('rules') OR public.can('add_fund') OR public.can('withdrawals') THEN
   IF v_key IN ('rules','task_categories','usdt_bdt_rate','bkash_number','nagad_number','bkash_enabled','nagad_enabled') THEN
    IF TG_OP='INSERT' THEN v_action:='setting.created'; ELSIF TG_OP='DELETE' THEN v_action:='setting.deleted'; ELSIF v_before->>'value' IS DISTINCT FROM v_after->>'value' THEN v_action:='setting.updated'; END IF;
    v_metadata:=jsonb_build_object('key',v_key,'value_changed',true);
   END IF;
  END IF;
 END CASE;
 IF v_action IS NOT NULL THEN INSERT INTO public.admin_audit_logs(actor_id,action,entity_type,entity_id,metadata) VALUES(v_actor,v_action,TG_TABLE_NAME,v_entity_id,v_metadata); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.capture_admin_audit_log() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.prevent_admin_audit_log_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $function$
BEGIN RAISE EXCEPTION 'Admin audit logs are immutable; create a corrective audit entry instead'; END;
$function$;
REVOKE ALL ON FUNCTION public.prevent_admin_audit_log_mutation() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS admin_audit_logs_immutable ON public.admin_audit_logs;
CREATE TRIGGER admin_audit_logs_immutable BEFORE UPDATE OR DELETE ON public.admin_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_audit_log_mutation();
NOTIFY pgrst,'reload schema';
COMMIT;