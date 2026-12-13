-- =====================================================================
-- AL WORKERS - MIGRATION 6: Step 1 task lifecycle, auto-approval, and
-- local payment methods. Idempotent; run after migration-5.
-- =====================================================================

-- 1) Task lifecycle states and payment metadata.
ALTER TABLE public.tasks
  DROP CONSTRAINT IF EXISTS tasks_status_check;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_status_check
  CHECK (status IN ('active', 'paused', 'closed', 'cancelled'));

ALTER TABLE public.add_fund_requests
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'usdt_bep20',
  ADD COLUMN IF NOT EXISTS bdt_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS sender_phone text NOT NULL DEFAULT '';

ALTER TABLE public.withdrawals
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'usdt_bep20',
  ADD COLUMN IF NOT EXISTS bdt_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS receiver_phone text NOT NULL DEFAULT '';

ALTER TABLE public.add_fund_requests
  DROP CONSTRAINT IF EXISTS add_fund_requests_payment_method_check;

ALTER TABLE public.add_fund_requests
  ADD CONSTRAINT add_fund_requests_payment_method_check
  CHECK (payment_method IN ('usdt_bep20', 'bkash', 'nagad'));

ALTER TABLE public.withdrawals
  DROP CONSTRAINT IF EXISTS withdrawals_payment_method_check;

ALTER TABLE public.withdrawals
  ADD CONSTRAINT withdrawals_payment_method_check
  CHECK (payment_method IN ('usdt_bep20', 'bkash', 'nagad'));

CREATE INDEX IF NOT EXISTS submissions_pending_created_at_idx
  ON public.submissions (created_at)
  WHERE status = 'on_review';

-- Public-readable settings already have a SELECT policy. Writes are performed
-- through the permission-checked SECURITY DEFINER RPC below, not direct table
-- writes, so no new RLS policy is required.
INSERT INTO public.settings (key, value)
VALUES
  ('usdt_bdt_rate', '122'),
  ('bkash_number', ''),
  ('nagad_number', ''),
  ('bkash_enabled', 'false'),
  ('nagad_enabled', 'false')
ON CONFLICT (key) DO NOTHING;

-- 2) Make task submission slot allocation serialize with pause/cancel.
CREATE OR REPLACE FUNCTION public.submit_task(
  p_task uuid,
  p_screenshot text,
  p_text text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_task record;
  v_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = p_task
   FOR UPDATE;

  IF NOT FOUND OR v_task.status <> 'active' THEN
    RAISE EXCEPTION 'Task not available';
  END IF;
  IF v_task.filled >= v_task.workers THEN
    RAISE EXCEPTION 'Task is full';
  END IF;
  IF v_task.poster = auth.uid() THEN
    RAISE EXCEPTION 'You cannot submit to your own task';
  END IF;

  SELECT status
    INTO v_status
    FROM public.profiles
   WHERE id = auth.uid();

  IF v_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Your account is restricted';
  END IF;
  IF v_task.proof_screenshot
     AND (p_screenshot IS NULL OR p_screenshot = '') THEN
    RAISE EXCEPTION 'Screenshot proof is required';
  END IF;
  IF v_task.proof_text
     AND (p_text IS NULL OR p_text = '') THEN
    RAISE EXCEPTION 'Text proof is required';
  END IF;

  INSERT INTO public.submissions (task_id, worker, screenshot_url, text_proof)
  VALUES (p_task, auth.uid(), COALESCE(p_screenshot, ''), COALESCE(p_text, ''))
  RETURNING id INTO v_id;

  UPDATE public.tasks
     SET filled = filled + 1,
         status = CASE WHEN filled + 1 >= workers THEN 'closed' ELSE status END
   WHERE id = p_task;

  RETURN v_id;
END;
$$;

-- 3) Keep manual approval and automatic approval mutually exclusive.
CREATE OR REPLACE FUNCTION public.approve_submission(p_submission uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission record;
  v_task record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
    INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id;

  IF v_task.poster <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.submissions
     SET status = 'approved'
   WHERE id = p_submission
     AND status = 'on_review';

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

-- A rejected proof releases its occupied slot. A paused/cancelled task is
-- deliberately not reopened; cancelled task proofs remain reviewable.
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
  v_submission record;
  v_task record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
    INTO v_submission
    FROM public.submissions
   WHERE id = p_submission
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = v_submission.task_id
   FOR UPDATE;

  IF v_task.poster <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_submission.status <> 'on_review' THEN
    RAISE EXCEPTION 'Already processed';
  END IF;

  UPDATE public.submissions
     SET status = 'rejected',
         reject_reason = COALESCE(p_reason, '')
   WHERE id = p_submission
     AND status = 'on_review';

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

-- 4) Poster task pause/resume.
CREATE OR REPLACE FUNCTION public.set_task_paused(
  p_task uuid,
  p_paused boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task record;
  v_new_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = p_task
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;
  IF v_task.poster <> auth.uid() THEN
    RAISE EXCEPTION 'Only the task poster can pause or resume this task';
  END IF;

  IF p_paused THEN
    IF v_task.status = 'paused' THEN
      RETURN 'paused';
    END IF;
    IF v_task.status <> 'active' THEN
      RAISE EXCEPTION 'Only an active task can be paused';
    END IF;
    v_new_status := 'paused';
  ELSE
    IF v_task.status = 'active' THEN
      RETURN 'active';
    END IF;
    IF v_task.status <> 'paused' THEN
      RAISE EXCEPTION 'Only a paused task can be resumed';
    END IF;
    v_new_status := CASE
      WHEN v_task.filled >= v_task.workers THEN 'closed'
      ELSE 'active'
    END;
  END IF;

  UPDATE public.tasks
     SET status = v_new_status
   WHERE id = p_task;

  RETURN v_new_status;
END;
$$;

-- 5) Cancel an active/paused task and refund only slots not yet occupied.
-- Pending submissions are intentionally retained and remain reviewable.
CREATE OR REPLACE FUNCTION public.cancel_and_refund_task(p_task uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task record;
  v_unused_slots integer;
  v_refund numeric(14, 2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
    INTO v_task
    FROM public.tasks
   WHERE id = p_task
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task not found';
  END IF;
  IF v_task.poster <> auth.uid() THEN
    RAISE EXCEPTION 'Only the task poster can cancel this task';
  END IF;
  IF v_task.status NOT IN ('active', 'paused') THEN
    RAISE EXCEPTION 'Only an active or paused task can be cancelled';
  END IF;

  v_unused_slots := GREATEST(v_task.workers - v_task.filled, 0);
  IF v_unused_slots <= 0 THEN
    RAISE EXCEPTION 'There are no unused slots to refund';
  END IF;

  v_refund := ROUND(v_unused_slots * v_task.price, 2);

  UPDATE public.tasks
     SET status = 'cancelled',
         escrow = GREATEST(escrow - v_refund, 0)
   WHERE id = p_task;

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance + v_refund
   WHERE id = v_task.poster;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Task poster profile not found';
  END IF;

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (
    v_task.poster,
    'task_cancel_refund',
    v_refund,
    'Refund for ' || v_unused_slots::text || ' unused slot(s) on task ' || v_task.title
  );

  RETURN v_refund;
END;
$$;

-- 6) Automatically approve submissions still awaiting review after 48 hours.
-- Row locking + status checks make this safe to race with manual review or
-- another concurrent invocation.
CREATE OR REPLACE FUNCTION public.process_auto_approvals()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submission record;
  v_processed integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  FOR v_submission IN
    SELECT s.id, s.worker, t.price, t.title
      FROM public.submissions AS s
      JOIN public.tasks AS t ON t.id = s.task_id
     WHERE s.status = 'on_review'
       AND s.created_at <= now() - interval '48 hours'
     ORDER BY s.created_at ASC
     LIMIT 100
     FOR UPDATE OF s SKIP LOCKED
  LOOP
    UPDATE public.submissions
       SET status = 'approved'
     WHERE id = v_submission.id
       AND status = 'on_review';

    IF FOUND THEN
      PERFORM set_config('app.bypass_profile_protect', 'true', true);
      UPDATE public.profiles
         SET balance = balance + v_submission.price
       WHERE id = v_submission.worker;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Worker profile not found for submission %', v_submission.id;
      END IF;

      INSERT INTO public.transactions ("user", type, amount, note)
      VALUES (
        v_submission.worker,
        'task_earning',
        v_submission.price,
        v_submission.title || ' (auto-approved after 48 hours)'
      );

      v_processed := v_processed + 1;
    END IF;
  END LOOP;

  RETURN v_processed;
END;
$$;

-- 7) Admin-configurable local payment methods.
CREATE OR REPLACE FUNCTION public.admin_update_payment_config(
  p_usdt_bdt_rate numeric,
  p_bkash_number text,
  p_nagad_number text,
  p_bkash_enabled boolean,
  p_nagad_enabled boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    public.is_admin()
    OR public.can('add_fund')
    OR public.can('withdrawals')
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  IF p_usdt_bdt_rate IS NULL OR p_usdt_bdt_rate <= 0 THEN
    RAISE EXCEPTION 'USDT to BDT rate must be greater than zero';
  END IF;

  INSERT INTO public.settings (key, value)
  VALUES
    ('usdt_bdt_rate', p_usdt_bdt_rate::text),
    ('bkash_number', COALESCE(TRIM(p_bkash_number), '')),
    ('nagad_number', COALESCE(TRIM(p_nagad_number), '')),
    ('bkash_enabled', p_bkash_enabled::text),
    ('nagad_enabled', p_nagad_enabled::text)
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value;
END;
$$;

-- Local add-fund requests are inserted through this RPC so the BDT amount
-- is calculated from the server-side configured rate, not trusted from UI.
CREATE OR REPLACE FUNCTION public.create_mobile_add_fund_request(
  p_amount numeric,
  p_payment_method text,
  p_sender_phone text,
  p_tx_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rate numeric;
  v_bdt_amount numeric(14, 2);
  v_enabled text;
  v_admin_number text;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Enter a valid USDT amount';
  END IF;
  IF p_payment_method NOT IN ('bkash', 'nagad') THEN
    RAISE EXCEPTION 'Unsupported local payment method';
  END IF;
  IF COALESCE(TRIM(p_sender_phone), '') = '' THEN
    RAISE EXCEPTION 'Sender phone number is required';
  END IF;
  IF COALESCE(TRIM(p_tx_hash), '') = '' THEN
    RAISE EXCEPTION 'Transaction ID is required';
  END IF;

  SELECT value::numeric
    INTO v_rate
    FROM public.settings
   WHERE key = 'usdt_bdt_rate';
  SELECT value
    INTO v_enabled
    FROM public.settings
   WHERE key = p_payment_method || '_enabled';
  SELECT value
    INTO v_admin_number
    FROM public.settings
   WHERE key = p_payment_method || '_number';

  IF v_rate IS NULL OR v_rate <= 0 THEN
    RAISE EXCEPTION 'Payment exchange rate is not configured';
  END IF;
  IF COALESCE(v_enabled, 'false') <> 'true'
     OR COALESCE(TRIM(v_admin_number), '') = '' THEN
    RAISE EXCEPTION 'This payment method is not available';
  END IF;

  v_bdt_amount := ROUND(p_amount * v_rate, 2);

  INSERT INTO public.add_fund_requests (
    "user", amount, sender_address, tx_hash,
    payment_method, bdt_amount, sender_phone
  )
  VALUES (
    auth.uid(), p_amount, '', TRIM(p_tx_hash),
    p_payment_method, v_bdt_amount, TRIM(p_sender_phone)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- Local withdrawals remain USDT-denominated in the wallet. The equivalent BDT
-- amount is calculated server-side and stored for the admin payout workflow.
CREATE OR REPLACE FUNCTION public.request_mobile_withdrawal(
  p_amount numeric,
  p_payment_method text,
  p_receiver_phone text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance numeric;
  v_status text;
  v_rate numeric;
  v_bdt_amount numeric(14, 2);
  v_enabled text;
  v_admin_number text;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_amount IS NULL OR p_amount < 2 THEN
    RAISE EXCEPTION 'Minimum withdraw is 2 USDT';
  END IF;
  IF p_payment_method NOT IN ('bkash', 'nagad') THEN
    RAISE EXCEPTION 'Unsupported local payment method';
  END IF;
  IF COALESCE(TRIM(p_receiver_phone), '') = '' THEN
    RAISE EXCEPTION 'Receiver phone number is required';
  END IF;

  SELECT balance, status
    INTO v_balance, v_status
    FROM public.profiles
   WHERE id = auth.uid()
   FOR UPDATE;

  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Your account is restricted';
  END IF;
  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  SELECT value::numeric
    INTO v_rate
    FROM public.settings
   WHERE key = 'usdt_bdt_rate';
  SELECT value
    INTO v_enabled
    FROM public.settings
   WHERE key = p_payment_method || '_enabled';
  SELECT value
    INTO v_admin_number
    FROM public.settings
   WHERE key = p_payment_method || '_number';

  IF v_rate IS NULL OR v_rate <= 0 THEN
    RAISE EXCEPTION 'Payment exchange rate is not configured';
  END IF;
  IF COALESCE(v_enabled, 'false') <> 'true'
     OR COALESCE(TRIM(v_admin_number), '') = '' THEN
    RAISE EXCEPTION 'This payment method is not available';
  END IF;

  v_bdt_amount := ROUND(p_amount * v_rate, 2);

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance - p_amount
   WHERE id = auth.uid();

  INSERT INTO public.withdrawals (
    "user", amount, address, payment_method, bdt_amount, receiver_phone
  )
  VALUES (
    auth.uid(), p_amount, TRIM(p_receiver_phone),
    p_payment_method, v_bdt_amount, TRIM(p_receiver_phone)
  )
  RETURNING id INTO v_id;

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (
    auth.uid(),
    'withdraw',
    -p_amount,
    'Withdraw via ' || p_payment_method || ' to ' || TRIM(p_receiver_phone)
      || ' (BDT ' || v_bdt_amount::text || ')'
  );

  RETURN v_id;
END;
$$;

-- 8) Explicitly remove default PUBLIC execute access from privileged RPCs.
REVOKE ALL ON FUNCTION public.set_task_paused(uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_and_refund_task(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_auto_approvals() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_payment_config(numeric, text, text, boolean, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_mobile_add_fund_request(numeric, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.request_mobile_withdrawal(numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_task(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_submission(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reject_submission(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.set_task_paused(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_and_refund_task(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_auto_approvals() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_payment_config(numeric, text, text, boolean, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_mobile_add_fund_request(numeric, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_mobile_withdrawal(numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_task(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_submission(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_submission(uuid, text) TO authenticated;

-- =====================================================================
-- DONE. Existing proofs storage policies, profile protection trigger,
-- SEO assets and header/sidebar files are intentionally untouched.
-- =====================================================================
