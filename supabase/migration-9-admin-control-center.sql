-- =====================================================================
-- AL Workers Phase 09: Admin Control Center
-- Additive and idempotent. Run after migration-8-support-center.sql.
-- This migration does NOT alter balances, campaign fees, or refund rules.
-- =====================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_permissions text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS status_reason text NOT NULL DEFAULT '';

-- Critical privilege-escalation fix: a normal user or sub-admin must never
-- be able to grant themselves admin_permissions through profiles UPDATE.
CREATE OR REPLACE FUNCTION public.protect_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Only trusted SECURITY DEFINER RPCs set this transaction-local bypass flag.
  -- Normal API updates still have all protected fields restored below.
  IF COALESCE(current_setting('app.bypass_profile_protect', true), '') = 'true' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    NEW.balance := OLD.balance;
    NEW.is_admin := OLD.is_admin;
    NEW.admin_permissions := OLD.admin_permissions;
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by := OLD.referred_by;

    IF NOT public.can('users') THEN
      NEW.status := OLD.status;
      NEW.status_reason := OLD.status_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect ON public.profiles;
CREATE TRIGGER profiles_protect
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile();

-- Normalize the permission grant surface. Only the super-admin RPC can
-- assign these allow-listed permissions.
CREATE OR REPLACE FUNCTION public.admin_set_permissions(
  p_user uuid,
  p_perms text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := ARRAY[
    'withdrawals', 'add_fund', 'tasks', 'users', 'support',
    'announcements', 'reports', 'rules', 'audit_logs',
    'referrals', 'platform_settings'
  ];
  v_requested text[] := COALESCE(p_perms, ARRAY[]::text[]);
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the super admin can grant sub-admin permissions';
  END IF;
  IF p_user IS NULL OR p_user = auth.uid() THEN
    RAISE EXCEPTION 'Choose another account to manage';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user) THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND is_admin) THEN
    RAISE EXCEPTION 'Super-admin permissions cannot be changed here';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM unnest(v_requested) AS requested(permission)
     WHERE requested.permission <> ALL(v_allowed)
  ) THEN
    RAISE EXCEPTION 'One or more permissions are not supported';
  END IF;

  UPDATE public.profiles
     SET admin_permissions = ARRAY(
       SELECT DISTINCT requested.permission
         FROM unnest(v_requested) AS requested(permission)
        ORDER BY requested.permission
     )
   WHERE id = p_user;
END;
$$;

-- Dedicated admin task moderation. It does not cancel campaigns or issue
-- refunds; refunds remain governed by the poster-only cancellation RPC.
CREATE OR REPLACE FUNCTION public.admin_set_task_paused(
  p_task uuid,
  p_paused boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = p_task
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF p_paused THEN
    IF v_task.status = 'paused' THEN
      RETURN 'paused';
    END IF;
    IF v_task.status <> 'active' THEN
      RAISE EXCEPTION 'Only an active task can be paused';
    END IF;
    v_status := 'paused';
  ELSE
    IF v_task.status = 'active' THEN
      RETURN 'active';
    END IF;
    IF v_task.status <> 'paused' THEN
      RAISE EXCEPTION 'Only a paused task can be resumed';
    END IF;
    v_status := CASE
      WHEN v_task.filled >= v_task.workers THEN 'closed'
      ELSE 'active'
    END;
  END IF;

  UPDATE public.tasks SET status = v_status WHERE id = p_task;
  RETURN v_status;
END;
$$;

-- Let task-permission admins review proofs without making them campaign owners.
CREATE OR REPLACE FUNCTION public.approve_submission(p_submission uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission public.submissions%ROWTYPE;
  v_task public.tasks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT * INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id;

  IF v_task.poster <> auth.uid() AND NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.submissions
     SET status = 'approved'
   WHERE id = p_submission AND status = 'on_review';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance + v_task.price
   WHERE id = v_submission.worker;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker profile not found';
  END IF;

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (v_submission.worker, 'task_earning', v_task.price, v_task.title);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_submission(
  p_submission uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission public.submissions%ROWTYPE;
  v_task public.tasks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT * INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id
   FOR UPDATE;

  IF v_task.poster <> auth.uid() AND NOT public.can('tasks') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;
  IF length(trim(COALESCE(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  UPDATE public.submissions
     SET status = 'rejected',
         reject_reason = trim(p_reason)
   WHERE id = p_submission AND status = 'on_review';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.tasks
     SET filled = GREATEST(filled - 1, 0)
   WHERE id = v_task.id;

  UPDATE public.tasks
     SET status = 'active'
   WHERE id = v_task.id
     AND status = 'closed'
     AND filled < workers;
END;
$$;

-- Support actions are permission-checked server-side; the UI never writes
-- admin replies or status changes directly to the tables.
CREATE OR REPLACE FUNCTION public.admin_support_reply(
  p_ticket uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('support') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 4000 THEN
    RAISE EXCEPTION 'Reply must contain 1 to 4000 characters';
  END IF;

  SELECT status INTO v_status
    FROM public.support_tickets
   WHERE id = p_ticket
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'Reopen the ticket before replying';
  END IF;

  INSERT INTO public.support_replies (ticket_id, message, from_admin)
  VALUES (p_ticket, v_message, true);

  UPDATE public.support_tickets
     SET status = 'answered'
   WHERE id = p_ticket;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_support_set_ticket_status(
  p_ticket uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('support') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_status NOT IN ('open', 'answered', 'closed') THEN
    RAISE EXCEPTION 'Invalid ticket status';
  END IF;

  UPDATE public.support_tickets
     SET status = p_status
   WHERE id = p_ticket;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
END;
$$;

DROP POLICY IF EXISTS "tickets select" ON public.support_tickets;
CREATE POLICY "tickets select"
ON public.support_tickets FOR SELECT
USING ("user" = auth.uid() OR public.can('support'));

DROP POLICY IF EXISTS "tickets update" ON public.support_tickets;
CREATE POLICY "tickets update"
ON public.support_tickets FOR UPDATE
USING ("user" = auth.uid() OR public.can('support'))
WITH CHECK ("user" = auth.uid() OR public.can('support'));

DROP POLICY IF EXISTS "replies select" ON public.support_replies;
CREATE POLICY "replies select"
ON public.support_replies FOR SELECT
USING (
  public.can('support')
  OR EXISTS (
    SELECT 1 FROM public.support_tickets st
     WHERE st.id = ticket_id AND st."user" = auth.uid()
  )
);

DROP POLICY IF EXISTS "replies insert" ON public.support_replies;
CREATE POLICY "replies insert"
ON public.support_replies FOR INSERT
WITH CHECK (
  (from_admin AND public.can('support'))
  OR (
    NOT from_admin
    AND EXISTS (
      SELECT 1 FROM public.support_tickets st
       WHERE st.id = ticket_id AND st."user" = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "reports select" ON public.reports;
CREATE POLICY "reports select"
ON public.reports FOR SELECT
USING (public.can('reports'));

-- Announcements are managed via checked RPCs, with audit events on create/edit/delete.
CREATE OR REPLACE FUNCTION public.admin_update_announcement(
  p_id uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_message text := trim(COALESCE(p_message, ''));
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF length(v_message) < 1 OR length(v_message) > 3000 THEN
    RAISE EXCEPTION 'Announcement must contain 1 to 3000 characters';
  END IF;

  UPDATE public.announcements
     SET message = v_message
   WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Announcement not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_announcement(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('announcements') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  DELETE FROM public.announcements WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Announcement not found';
  END IF;
END;
$$;

-- Read-only, privacy-conscious admin summaries. No phone, address, email,
-- support text, task proof or financial transaction notes are returned.
CREATE OR REPLACE FUNCTION public.admin_get_referral_summary()
RETURNS TABLE (
  referrer_id uuid,
  username text,
  referral_code text,
  referred_count bigint,
  referral_bonus numeric,
  last_referral_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('referrals') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.referral_code,
    (SELECT count(*)::bigint FROM public.profiles r WHERE r.referred_by = p.id),
    COALESCE((
      SELECT sum(tx.amount)
        FROM public.transactions tx
       WHERE tx."user" = p.id AND tx.type = 'referral_bonus'
    ), 0::numeric),
    (SELECT max(r.created_at) FROM public.profiles r WHERE r.referred_by = p.id)
  FROM public.profiles p
  WHERE EXISTS (SELECT 1 FROM public.profiles r WHERE r.referred_by = p.id)
     OR EXISTS (
       SELECT 1 FROM public.transactions tx
        WHERE tx."user" = p.id AND tx.type = 'referral_bonus'
     )
  ORDER BY 4 DESC, 6 DESC NULLS LAST
  LIMIT 500;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_user_role_summary()
RETURNS TABLE (
  user_id uuid,
  tasks_posted bigint,
  submissions_made bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('users') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    (SELECT count(*)::bigint FROM public.tasks t WHERE t.poster = p.id),
    (SELECT count(*)::bigint FROM public.submissions s WHERE s.worker = p.id)
  FROM public.profiles p
  ORDER BY p.created_at DESC
  LIMIT 5000;
END;
$$;

-- Admin-managed categories are limited to the category IDs already supported
-- by the Worker and Advertiser interfaces.
CREATE OR REPLACE FUNCTION public.admin_update_task_categories(p_categories text[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := ARRAY[
    'youtube', 'facebook', 'telegram', 'website_visit',
    'app_install', 'social_media', 'other'
  ];
BEGIN
  IF auth.uid() IS NULL OR NOT public.can('platform_settings') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF p_categories IS NULL OR cardinality(p_categories) < 1 OR cardinality(p_categories) > 7 THEN
    RAISE EXCEPTION 'Select between 1 and 7 categories';
  END IF;
  IF NOT ('other' = ANY(p_categories)) THEN
    RAISE EXCEPTION 'The Other category must remain enabled';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(p_categories) AS category(value)
     WHERE category.value <> ALL(v_allowed)
  ) THEN
    RAISE EXCEPTION 'Unsupported category';
  END IF;
  IF cardinality(p_categories) <> (
    SELECT count(DISTINCT value)::integer FROM unnest(p_categories) AS category(value)
  ) THEN
    RAISE EXCEPTION 'Duplicate categories are not allowed';
  END IF;

  INSERT INTO public.settings (key, value)
  VALUES ('task_categories', to_jsonb(p_categories)::text)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END;
$$;

-- Immutable, append-only audit table. Authenticated clients can only read it
-- when granted the audit_logs permission; writes happen through DB triggers.
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx
  ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_actor_id_idx
  ON public.admin_audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_entity_idx
  ON public.admin_audit_logs (entity_type, entity_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;
GRANT SELECT ON public.admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS "admin audit logs read" ON public.admin_audit_logs;
CREATE POLICY "admin audit logs read"
ON public.admin_audit_logs FOR SELECT
TO authenticated
USING (public.is_admin() OR public.can('audit_logs'));

CREATE OR REPLACE FUNCTION public.capture_admin_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_before jsonb;
  v_after jsonb;
  v_action text;
  v_entity_id text;
  v_metadata jsonb := '{}'::jsonb;
  v_owner uuid;
  v_key text;
BEGIN
  IF v_actor IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_before := to_jsonb(OLD);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_after := to_jsonb(NEW);
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'profiles' THEN
      v_entity_id := COALESCE(v_after->>'id', v_before->>'id');
      IF TG_OP = 'UPDATE'
         AND v_entity_id IS DISTINCT FROM v_actor::text
         AND (public.is_admin() OR public.can('users')) THEN
        IF v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
          v_action := 'profile.status_changed';
          v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
        ELSIF v_before->>'balance' IS DISTINCT FROM v_after->>'balance' THEN
          v_action := 'profile.balance_changed';
          v_metadata := jsonb_build_object('balance_changed', true);
        ELSIF v_before->'admin_permissions' IS DISTINCT FROM v_after->'admin_permissions' THEN
          v_action := 'profile.permissions_changed';
          v_metadata := jsonb_build_object('permissions_changed', true);
        ELSIF v_before->>'is_admin' IS DISTINCT FROM v_after->>'is_admin' THEN
          v_action := 'profile.admin_role_changed';
          v_metadata := jsonb_build_object('admin_role_changed', true);
        END IF;
      END IF;

    WHEN 'tasks' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('tasks')
         AND (v_after->>'poster')::uuid <> v_actor THEN
        v_action := 'task.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'submissions' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status' THEN
        SELECT poster INTO v_owner
          FROM public.tasks
         WHERE id = (v_after->>'task_id')::uuid;
        IF v_owner IS DISTINCT FROM v_actor AND public.can('tasks') THEN
          v_action := 'submission.reviewed';
          v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
        END IF;
      END IF;

    WHEN 'withdrawals' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('withdrawals')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'withdrawal.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'add_fund_requests' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('add_fund')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'deposit.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'support_tickets' THEN
      v_entity_id := v_after->>'id';
      IF TG_OP = 'UPDATE'
         AND v_before->>'status' IS DISTINCT FROM v_after->>'status'
         AND public.can('support')
         AND (v_after->>'user')::uuid <> v_actor THEN
        v_action := 'support.status_changed';
        v_metadata := jsonb_build_object('from', v_before->>'status', 'to', v_after->>'status');
      END IF;

    WHEN 'support_replies' THEN
      v_entity_id := v_after->>'ticket_id';
      IF TG_OP = 'INSERT'
         AND COALESCE((v_after->>'from_admin')::boolean, false)
         AND public.can('support') THEN
        v_action := 'support.reply_sent';
        v_metadata := jsonb_build_object('reply_created', true);
      END IF;

    WHEN 'announcements' THEN
      v_entity_id := COALESCE(v_after->>'id', v_before->>'id');
      IF public.can('announcements') THEN
        IF TG_OP = 'INSERT' THEN
          v_action := 'announcement.created';
        ELSIF TG_OP = 'UPDATE' AND v_before->>'message' IS DISTINCT FROM v_after->>'message' THEN
          v_action := 'announcement.edited';
        ELSIF TG_OP = 'DELETE' THEN
          v_action := 'announcement.deleted';
        END IF;
      END IF;

    WHEN 'settings' THEN
      v_key := COALESCE(v_after->>'key', v_before->>'key');
      v_entity_id := v_key;
      IF (
        public.is_admin()
        OR public.can('platform_settings')
        OR public.can('rules')
        OR public.can('add_fund')
        OR public.can('withdrawals')
      ) THEN
        IF v_key IN ('rules', 'task_categories', 'usdt_bdt_rate', 'bkash_number', 'nagad_number', 'bkash_enabled', 'nagad_enabled') THEN
          IF TG_OP = 'INSERT' THEN
            v_action := 'setting.created';
          ELSIF TG_OP = 'DELETE' THEN
            v_action := 'setting.deleted';
          ELSIF v_before->>'value' IS DISTINCT FROM v_after->>'value' THEN
            v_action := 'setting.updated';
          END IF;
          v_metadata := jsonb_build_object('key', v_key, 'value_changed', true);
        END IF;
      END IF;
  END CASE;

  IF v_action IS NOT NULL THEN
    INSERT INTO public.admin_audit_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, TG_TABLE_NAME, v_entity_id, v_metadata);
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_audit_profiles ON public.profiles;
CREATE TRIGGER admin_audit_profiles
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_tasks ON public.tasks;
CREATE TRIGGER admin_audit_tasks
AFTER UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_submissions ON public.submissions;
CREATE TRIGGER admin_audit_submissions
AFTER UPDATE ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_withdrawals ON public.withdrawals;
CREATE TRIGGER admin_audit_withdrawals
AFTER UPDATE ON public.withdrawals
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_add_funds ON public.add_fund_requests;
CREATE TRIGGER admin_audit_add_funds
AFTER UPDATE ON public.add_fund_requests
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_support_tickets ON public.support_tickets;
CREATE TRIGGER admin_audit_support_tickets
AFTER UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_support_replies ON public.support_replies;
CREATE TRIGGER admin_audit_support_replies
AFTER INSERT ON public.support_replies
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_announcements ON public.announcements;
CREATE TRIGGER admin_audit_announcements
AFTER INSERT OR UPDATE OR DELETE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

DROP TRIGGER IF EXISTS admin_audit_settings ON public.settings;
CREATE TRIGGER admin_audit_settings
AFTER INSERT OR UPDATE OR DELETE ON public.settings
FOR EACH ROW EXECUTE FUNCTION public.capture_admin_audit_log();

GRANT EXECUTE ON FUNCTION public.admin_set_permissions(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_task_paused(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_submission(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_submission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_support_reply(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_support_set_ticket_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_announcement(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_announcement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_referral_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_user_role_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_task_categories(text[]) TO authenticated;

-- Initial category configuration. Existing user data and balances are untouched.
INSERT INTO public.settings (key, value)
VALUES ('task_categories', '["youtube","facebook","telegram","website_visit","app_install","social_media","other"]')
ON CONFLICT (key) DO NOTHING;
