-- =====================================================================
-- AL WORKERS - MIGRATION 7: Step 2 categories, notifications, worker
-- quality, duplicate protection, and device-based bonus guard.
-- Run after supabase/migration-6-step1.sql. Safe to run repeatedly.
-- =====================================================================

-- 1) Task categories. Existing rows receive the default "other".
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'other';

UPDATE public.tasks
   SET category = 'other'
 WHERE category IS NULL
    OR category NOT IN ('youtube', 'facebook', 'telegram', 'website_visit',
                        'app_install', 'social_media', 'other');

ALTER TABLE public.tasks ALTER COLUMN category SET DEFAULT 'other';
ALTER TABLE public.tasks ALTER COLUMN category SET NOT NULL;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_category_check;
ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_category_check
  CHECK (category IN ('youtube', 'facebook', 'telegram', 'website_visit',
                      'app_install', 'social_media', 'other'));

CREATE INDEX IF NOT EXISTS tasks_category_status_created_at_idx
  ON public.tasks (category, status, created_at DESC);

-- Replace migration-5's 9-argument post_task with a 10-argument function
-- whose final parameter has a default. This avoids ambiguous RPC overloads.
DROP FUNCTION IF EXISTS public.post_task(text, text, jsonb, numeric, integer,
                                         boolean, boolean, text, text);

CREATE OR REPLACE FUNCTION public.post_task(
  p_title text,
  p_details text,
  p_links jsonb,
  p_price numeric,
  p_workers integer,
  p_proof_screenshot boolean,
  p_proof_text boolean,
  p_proof_screenshot_instruction text,
  p_proof_text_instruction text,
  p_category text DEFAULT 'other'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_total numeric;
  v_fee numeric;
  v_balance numeric;
  v_status text;
  v_first text;
  v_category text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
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
  IF p_price IS NULL OR p_price <= 0 OR p_workers IS NULL OR p_workers < 1 THEN
    RAISE EXCEPTION 'Enter a valid price and worker count';
  END IF;

  v_total := p_price * p_workers;
  v_fee := round(v_total * 0.1, 6);
  IF v_balance < v_total + v_fee THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  v_first := COALESCE((p_links -> 0 ->> 'url'), '');
  v_category := CASE
    WHEN p_category IN ('youtube', 'facebook', 'telegram', 'website_visit',
                        'app_install', 'social_media', 'other') THEN p_category
    ELSE 'other'
  END;

  INSERT INTO public.tasks (
    poster, title, details, link, links, price, workers, fee, escrow,
    proof_screenshot, proof_text, proof_screenshot_instruction,
    proof_text_instruction, category
  )
  VALUES (
    auth.uid(), p_title, p_details, v_first, p_links, p_price, p_workers,
    v_fee, v_total + v_fee, p_proof_screenshot, p_proof_text,
    p_proof_screenshot_instruction, p_proof_text_instruction, v_category
  )
  RETURNING id INTO v_id;

  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  UPDATE public.profiles
     SET balance = balance - (v_total + v_fee)
   WHERE id = auth.uid();

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (auth.uid(), 'task_post', -(v_total + v_fee), p_title);

  INSERT INTO public.transactions ("user", type, amount, note)
  VALUES (NULL, 'site_fee', v_fee, 'Admin fee: ' || p_title);

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_task(text, text, jsonb, numeric, integer,
                                        boolean, boolean, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.post_task(text, text, jsonb, numeric, integer,
                                           boolean, boolean, text, text, text) TO authenticated;

-- 2) Enforce duplicate submission blocking in the authoritative RPC.
-- The current app's pending submission state is named "on_review".
-- A task row lock serializes concurrent submissions to this task.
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

  IF EXISTS (
    SELECT 1
      FROM public.submissions
     WHERE task_id = p_task
       AND worker = auth.uid()
       AND status IN ('on_review', 'approved')
  ) THEN
    RAISE EXCEPTION 'You already have a pending or approved submission for this task';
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

REVOKE ALL ON FUNCTION public.submit_task(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_task(uuid, text, text) TO authenticated;

-- 3) Device-linked signup bonus claims. Existing profiles default to already
-- claimed; new auth-trigger-created profiles stay eligible until first
-- authenticated profile load claims its browser device. This also supports OAuth.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS device_id text,
  ADD COLUMN IF NOT EXISTS signup_bonus_claimed boolean NOT NULL DEFAULT true;

UPDATE public.profiles
   SET signup_bonus_claimed = true
 WHERE signup_bonus_claimed IS NULL;

CREATE TABLE IF NOT EXISTS public.device_bonus_claims (
  device_id text PRIMARY KEY,
  claimed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claimed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.device_bonus_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.device_bonus_claims FROM anon, authenticated;

-- Keep protect_profile's existing bypass and protected-field behavior. The
-- two new security fields are protected from direct client profile updates too.
CREATE OR REPLACE FUNCTION public.protect_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('app.bypass_profile_protect', true), '') = 'true' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    NEW.balance := OLD.balance;
    NEW.is_admin := OLD.is_admin;
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by := OLD.referred_by;
    NEW.device_id := OLD.device_id;
    NEW.signup_bonus_claimed := OLD.signup_bonus_claimed;

    IF NOT public.can('users') THEN
      NEW.status := OLD.status;
      NEW.status_reason := OLD.status_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Keep signup profile creation intact, but defer the welcome/referral credits
-- until a device claim is confirmed after authentication. No bonus update here.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ref_code text;
  v_referrer_id uuid;
  v_device_id text;
  v_is_admin boolean;
BEGIN
  v_ref_code := NEW.raw_user_meta_data->>'referral_code';
  v_device_id := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'device_id', '')), '');
  IF v_device_id IS NOT NULL AND length(v_device_id) NOT BETWEEN 12 AND 128 THEN
    v_device_id := NULL;
  END IF;

  IF v_ref_code IS NOT NULL AND v_ref_code <> '' THEN
    SELECT id
      INTO v_referrer_id
      FROM public.profiles
     WHERE referral_code = v_ref_code
       AND id <> NEW.id
     LIMIT 1;
  END IF;

  v_is_admin := lower(COALESCE(NEW.email, '')) = 'mdleyon611@gmail.com';

  INSERT INTO public.profiles (
    id, email, name, username, referral_code, balance, referred_by,
    is_admin, device_id, signup_bonus_claimed
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', 'User'),
    COALESCE(NEW.raw_user_meta_data->>'username', 'user' || floor(random()*1000000)::text),
    'AL' || lpad((floor(random()*999999)+1)::text, 6, '0'),
    0,
    v_referrer_id,
    v_is_admin,
    v_device_id,
    false
  );

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_signup_bonus_for_device(p_device_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_claimed boolean;
  v_bonus_already_claimed boolean;
  v_existing_owner uuid;
  v_referrer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT signup_bonus_claimed, referred_by
    INTO v_bonus_already_claimed, v_referrer_id
    FROM public.profiles
   WHERE id = auth.uid()
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF p_device_id IS NULL OR length(trim(p_device_id)) NOT BETWEEN 12 AND 128 THEN
    PERFORM set_config('app.bypass_profile_protect', 'true', true);
    UPDATE public.profiles
       SET signup_bonus_claimed = true
     WHERE id = auth.uid()
       AND signup_bonus_claimed = false;
    RETURN false;
  END IF;

  INSERT INTO public.device_bonus_claims (device_id, claimed_by)
  VALUES (trim(p_device_id), auth.uid())
  ON CONFLICT (device_id) DO NOTHING
  RETURNING true INTO v_claimed;

  IF COALESCE(v_claimed, false) = false THEN
    SELECT claimed_by
      INTO v_existing_owner
      FROM public.device_bonus_claims
     WHERE device_id = trim(p_device_id);
    v_claimed := v_existing_owner = auth.uid();
  END IF;

  IF NOT v_bonus_already_claimed AND v_claimed THEN
    PERFORM set_config('app.bypass_profile_protect', 'true', true);
    UPDATE public.profiles
       SET balance = balance + 0.2,
           device_id = trim(p_device_id),
           signup_bonus_claimed = true
     WHERE id = auth.uid();

    INSERT INTO public.transactions ("user", type, amount, note)
    VALUES (auth.uid(), 'welcome_bonus', 0.2, 'Welcome bonus');

    IF v_referrer_id IS NOT NULL AND v_referrer_id <> auth.uid() THEN
      PERFORM set_config('app.bypass_profile_protect', 'true', true);
      UPDATE public.profiles
         SET balance = balance + 0.1
       WHERE id = v_referrer_id;

      INSERT INTO public.transactions ("user", type, amount, note)
      VALUES (v_referrer_id, 'referral_bonus', 0.1, 'Referral bonus');
    END IF;

    RETURN true;
  END IF;

  -- Existing profiles have already received any historical bonus. Register
  -- unseen devices without granting another bonus.
  PERFORM set_config('app.bypass_profile_protect', 'true', true);
  IF v_claimed THEN
    UPDATE public.profiles
       SET device_id = COALESCE(NULLIF(device_id, ''), trim(p_device_id)),
           signup_bonus_claimed = true
     WHERE id = auth.uid();
  ELSE
    UPDATE public.profiles
       SET signup_bonus_claimed = true
     WHERE id = auth.uid()
       AND signup_bonus_claimed = false;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_signup_bonus_for_device(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_signup_bonus_for_device(text) TO authenticated;

-- 4) Prevent reuse of a non-empty add_fund_requests.tx_hash. This is the
-- Step 1 field used by the UI as Transaction ID / TrxID. Comparisons ignore
-- surrounding whitespace and case; an advisory lock serializes concurrent uses.
CREATE INDEX IF NOT EXISTS add_fund_requests_tx_hash_lookup_idx
  ON public.add_fund_requests (lower(trim(tx_hash)))
  WHERE NULLIF(trim(tx_hash), '') IS NOT NULL;

CREATE OR REPLACE FUNCTION public.prevent_duplicate_add_fund_trx_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tx_id text;
BEGIN
  v_tx_id := lower(trim(COALESCE(NEW.tx_hash, '')));
  IF v_tx_id = '' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_tx_id));

  IF EXISTS (
    SELECT 1
      FROM public.add_fund_requests
     WHERE lower(trim(tx_hash)) = v_tx_id
       AND id IS DISTINCT FROM NEW.id
  ) THEN
    RAISE EXCEPTION 'This Transaction ID has already been used';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS add_fund_requests_prevent_duplicate_trx_id
  ON public.add_fund_requests;
CREATE TRIGGER add_fund_requests_prevent_duplicate_trx_id
BEFORE INSERT OR UPDATE OF tx_hash ON public.add_fund_requests
FOR EACH ROW
EXECUTE FUNCTION public.prevent_duplicate_add_fund_trx_id();

-- 5) Private notification inbox.
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  link text NOT NULL DEFAULT '/dashboard',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_created_at_idx
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON public.notifications (user_id, is_read)
  WHERE is_read = false;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

CREATE OR REPLACE FUNCTION public.create_user_notification(
  p_user_id uuid,
  p_title text,
  p_message text,
  p_link text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, link)
  VALUES (
    p_user_id,
    COALESCE(p_title, 'Notification'),
    COALESCE(p_message, ''),
    COALESCE(NULLIF(p_link, ''), '/dashboard')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.create_user_notification(uuid, text, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.notify_submission_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_task_title text;
  v_title text;
  v_message text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status
     OR NEW.status NOT IN ('approved', 'rejected') THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_task_title
    FROM public.tasks
   WHERE id = NEW.task_id;

  IF NEW.status = 'approved' THEN
    v_title := 'Task approved';
    v_message := COALESCE(v_task_title, 'Your task') || ' submission was approved.';
  ELSE
    v_title := 'Task rejected';
    v_message := COALESCE(v_task_title, 'Your task') || ' submission was rejected.';
  END IF;

  PERFORM public.create_user_notification(NEW.worker, v_title, v_message, '/my-task');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS submissions_notify_worker_status ON public.submissions;
CREATE TRIGGER submissions_notify_worker_status
AFTER UPDATE OF status ON public.submissions
FOR EACH ROW
EXECUTE FUNCTION public.notify_submission_status();

CREATE OR REPLACE FUNCTION public.notify_add_fund_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_title text;
  v_message text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status
     OR NEW.status NOT IN ('verified', 'rejected') THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'verified' THEN
    v_title := 'Add Fund approved';
    v_message := 'Your ' || COALESCE(NEW.amount, 0)::text || ' USDT add-fund request was approved.';
  ELSE
    v_title := 'Add Fund rejected';
    v_message := 'Your ' || COALESCE(NEW.amount, 0)::text || ' USDT add-fund request was rejected.';
  END IF;

  PERFORM public.create_user_notification(NEW."user", v_title, v_message, '/add-fund');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS add_fund_requests_notify_status ON public.add_fund_requests;
CREATE TRIGGER add_fund_requests_notify_status
AFTER UPDATE OF status ON public.add_fund_requests
FOR EACH ROW
EXECUTE FUNCTION public.notify_add_fund_status();

CREATE OR REPLACE FUNCTION public.notify_withdrawal_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_title text;
  v_message text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status
     OR NEW.status NOT IN ('complete', 'rejected') THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'complete' THEN
    v_title := 'Withdrawal completed';
    v_message := 'Your ' || COALESCE(NEW.amount, 0)::text || ' USDT withdrawal has been completed.';
  ELSE
    v_title := 'Withdrawal rejected';
    v_message := 'Your ' || COALESCE(NEW.amount, 0)::text || ' USDT withdrawal was rejected.';
  END IF;

  PERFORM public.create_user_notification(NEW."user", v_title, v_message, '/withdraw');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS withdrawals_notify_status ON public.withdrawals;
CREATE TRIGGER withdrawals_notify_status
AFTER UPDATE OF status ON public.withdrawals
FOR EACH ROW
EXECUTE FUNCTION public.notify_withdrawal_status();

CREATE OR REPLACE FUNCTION public.notify_support_admin_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_subject text;
BEGIN
  IF NEW.from_admin IS DISTINCT FROM true THEN
    RETURN NEW;
  END IF;

  SELECT "user", subject
    INTO v_user_id, v_subject
    FROM public.support_tickets
   WHERE id = NEW.ticket_id;

  PERFORM public.create_user_notification(
    v_user_id,
    'Support replied',
    'An admin replied to your support ticket: ' || COALESCE(v_subject, ''),
    '/support'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS support_replies_notify_admin_reply ON public.support_replies;
CREATE TRIGGER support_replies_notify_admin_reply
AFTER INSERT ON public.support_replies
FOR EACH ROW
EXECUTE FUNCTION public.notify_support_admin_reply();

CREATE OR REPLACE FUNCTION public.notify_referral_bonus()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.type = 'referral_bonus' AND NEW."user" IS NOT NULL THEN
    PERFORM public.create_user_notification(
      NEW."user",
      'Referral bonus earned',
      'You received a 0.1 USDT referral bonus.',
      '/referral'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS transactions_notify_referral_bonus ON public.transactions;
CREATE TRIGGER transactions_notify_referral_bonus
AFTER INSERT ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.notify_referral_bonus();

-- 6) Aggregate worker reputation endpoint for posters' ProofReview page.
CREATE OR REPLACE FUNCTION public.get_worker_quality_stats(p_workers uuid[])
RETURNS TABLE (
  worker_id uuid,
  completed_tasks bigint,
  approval_rate numeric,
  verified_pro boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF COALESCE(cardinality(p_workers), 0) > 100 THEN
    RAISE EXCEPTION 'A maximum of 100 worker IDs can be requested';
  END IF;

  RETURN QUERY
  WITH requested_workers AS (
    SELECT DISTINCT u.worker_id
      FROM unnest(COALESCE(p_workers, ARRAY[]::uuid[])) AS u(worker_id)
  ),
  worker_stats AS (
    SELECT s.worker,
           count(*) FILTER (WHERE s.status = 'approved')::bigint AS approved_count,
           count(*) FILTER (WHERE s.status IN ('approved', 'rejected'))::bigint AS reviewed_count
      FROM public.submissions AS s
      JOIN requested_workers AS r ON r.worker_id = s.worker
     GROUP BY s.worker
  )
  SELECT r.worker_id,
         COALESCE(ws.approved_count, 0)::bigint,
         CASE
           WHEN COALESCE(ws.reviewed_count, 0) > 0
           THEN round(100.0 * COALESCE(ws.approved_count, 0) / ws.reviewed_count, 1)
           ELSE 0::numeric
         END,
         COALESCE(ws.approved_count, 0) >= 5
           AND COALESCE(ws.reviewed_count, 0) > 0
           AND (100.0 * COALESCE(ws.approved_count, 0) / ws.reviewed_count) >= 90
    FROM requested_workers AS r
    LEFT JOIN worker_stats AS ws ON ws.worker = r.worker_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_worker_quality_stats(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_worker_quality_stats(uuid[]) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- =====================================================================
-- End of Step 2 migration.
-- =====================================================================
