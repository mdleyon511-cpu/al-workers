-- Notification center foundation: RLS-safe read state, activity triggers and realtime.

REVOKE INSERT, UPDATE, DELETE ON TABLE public.notifications FROM anon, authenticated;
GRANT UPDATE (is_read) ON TABLE public.notifications TO authenticated;
REVOKE EXECUTE ON FUNCTION public.create_user_notification(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_task_submission_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_poster uuid; v_task_title text; v_worker_name text;
BEGIN
  SELECT t.poster, t.title INTO v_poster, v_task_title
    FROM public.tasks t WHERE t.id = NEW.task_id;
  IF v_poster IS NULL OR v_poster = NEW.worker THEN RETURN NEW; END IF;
  SELECT NULLIF(pg_catalog.btrim(pp.username), '') INTO v_worker_name
    FROM public.public_profiles pp WHERE pp.id = NEW.worker;
  PERFORM public.create_user_notification(
    v_poster, 'New task submission',
    COALESCE(v_worker_name, 'A worker') || ' submitted proof for "' ||
      COALESCE(pg_catalog.left(v_task_title, 120), 'your task') || '".',
    '/advertiser'
  );
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS submissions_notify_advertiser_submission ON public.submissions;
CREATE TRIGGER submissions_notify_advertiser_submission AFTER INSERT ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.notify_task_submission_created();

CREATE OR REPLACE FUNCTION public.notify_task_status_change_to_workers()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_title text; v_message text; v_worker_id uuid;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  CASE NEW.status
    WHEN 'paused' THEN
      v_title := 'Task paused';
      v_message := 'The advertiser paused "' || COALESCE(NEW.title, 'your task') ||
        '". Check your pending submission for updates.';
    WHEN 'active' THEN
      v_title := 'Task resumed';
      v_message := 'The advertiser resumed "' || COALESCE(NEW.title, 'your task') || '".';
    WHEN 'cancelled' THEN
      v_title := 'Task cancelled';
      v_message := '"' || COALESCE(NEW.title, 'Your task') ||
        '" was cancelled by the advertiser. Any pending proof will remain subject to review.';
    ELSE RETURN NEW;
  END CASE;
  FOR v_worker_id IN
    SELECT DISTINCT s.worker FROM public.submissions s
    WHERE s.task_id = NEW.id AND s.status = 'on_review' AND s.worker IS NOT NULL
  LOOP
    PERFORM public.create_user_notification(v_worker_id, v_title, v_message, '/my-task');
  END LOOP;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS tasks_notify_pending_workers_status ON public.tasks;
CREATE TRIGGER tasks_notify_pending_workers_status AFTER UPDATE OF status ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.notify_task_status_change_to_workers();

CREATE OR REPLACE FUNCTION public.notify_profile_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_title text; v_message text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  CASE NEW.status
    WHEN 'restricted' THEN
      v_title := 'Account restricted';
      v_message := 'Some account features have been restricted. ' ||
        COALESCE(NULLIF(pg_catalog.btrim(NEW.status_reason), ''), 'Open your profile or contact support for details.');
    WHEN 'suspended' THEN
      v_title := 'Account suspended';
      v_message := 'Your account has been suspended. ' ||
        COALESCE(NULLIF(pg_catalog.btrim(NEW.status_reason), ''), 'Contact support if you need help.');
    ELSE
      v_title := 'Account status updated';
      v_message := 'Your account status is now active.';
  END CASE;
  PERFORM public.create_user_notification(NEW.id, v_title, v_message, '/profile');
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS profiles_notify_status_change ON public.profiles;
CREATE TRIGGER profiles_notify_status_change AFTER UPDATE OF status ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.notify_profile_status_change();

CREATE OR REPLACE FUNCTION public.notify_announcement_published()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_message text;
BEGIN
  v_message := pg_catalog.left(
    pg_catalog.regexp_replace(COALESCE(NEW.message, ''), '[[:space:]]+', ' ', 'g'), 240
  );
  INSERT INTO public.notifications (user_id, title, message, link)
  SELECT p.id, 'New announcement', v_message, '/announcements'
  FROM public.profiles p WHERE p.id IS DISTINCT FROM auth.uid();
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS announcements_notify_users ON public.announcements;
CREATE TRIGGER announcements_notify_users AFTER INSERT ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_published();

CREATE OR REPLACE FUNCTION public.notify_admin_new_support_ticket()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_admin_id uuid;
BEGIN
  FOR v_admin_id IN
    SELECT p.id FROM public.profiles p
    WHERE (p.is_admin IS TRUE OR COALESCE(pg_catalog.array_length(p.admin_permissions, 1), 0) > 0)
      AND p.id IS DISTINCT FROM NEW."user" AND p.id IS DISTINCT FROM auth.uid()
  LOOP
    PERFORM public.create_user_notification(
      v_admin_id, 'New support ticket',
      'A user submitted a support ticket: "' || COALESCE(NEW.subject, '') || '".', '/admin'
    );
  END LOOP;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS support_tickets_notify_admins ON public.support_tickets;
CREATE TRIGGER support_tickets_notify_admins AFTER INSERT ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.notify_admin_new_support_ticket();

CREATE OR REPLACE FUNCTION public.notify_admin_new_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_admin_id uuid;
BEGIN
  FOR v_admin_id IN
    SELECT p.id FROM public.profiles p
    WHERE (p.is_admin IS TRUE OR COALESCE(pg_catalog.array_length(p.admin_permissions, 1), 0) > 0)
      AND p.id IS DISTINCT FROM NEW.reporter AND p.id IS DISTINCT FROM auth.uid()
  LOOP
    PERFORM public.create_user_notification(
      v_admin_id, 'New report received',
      'A user submitted a new report for moderation.', '/admin'
    );
  END LOOP;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS reports_notify_admins ON public.reports;
CREATE TRIGGER reports_notify_admins AFTER INSERT ON public.reports
FOR EACH ROW EXECUTE FUNCTION public.notify_admin_new_report();

CREATE OR REPLACE FUNCTION public.notify_admin_new_wallet_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_admin_id uuid; v_request_label text; v_method text; v_amount_text text;
BEGIN
  IF TG_TABLE_NAME = 'withdrawals' THEN v_request_label := 'withdrawal';
  ELSE v_request_label := 'add-fund'; END IF;
  v_method := COALESCE(NULLIF(NEW.payment_method, ''), 'usdt_bep20');
  IF v_method IN ('bkash', 'nagad') AND NEW.bdt_amount IS NOT NULL THEN
    v_amount_text := 'BDT ' || NEW.bdt_amount::text || ' (' || v_method || ')';
  ELSE
    v_amount_text := COALESCE(NEW.amount, 0)::text || ' USDT (' || v_method || ')';
  END IF;
  FOR v_admin_id IN
    SELECT p.id FROM public.profiles p
    WHERE (p.is_admin IS TRUE OR COALESCE(pg_catalog.array_length(p.admin_permissions, 1), 0) > 0)
      AND p.id IS DISTINCT FROM NEW."user" AND p.id IS DISTINCT FROM auth.uid()
  LOOP
    PERFORM public.create_user_notification(
      v_admin_id, 'New ' || v_request_label || ' request',
      'A user submitted a ' || v_request_label || ' request for ' || v_amount_text || '.', '/admin'
    );
  END LOOP;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS add_fund_requests_notify_admins_new ON public.add_fund_requests;
CREATE TRIGGER add_fund_requests_notify_admins_new AFTER INSERT ON public.add_fund_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_admin_new_wallet_request();
DROP TRIGGER IF EXISTS withdrawals_notify_admins_new ON public.withdrawals;
CREATE TRIGGER withdrawals_notify_admins_new AFTER INSERT ON public.withdrawals
FOR EACH ROW EXECUTE FUNCTION public.notify_admin_new_wallet_request();

CREATE OR REPLACE FUNCTION public.notify_wallet_transaction_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF NEW."user" IS NULL THEN RETURN NEW; END IF;
  IF NEW.type = 'welcome_bonus' THEN
    PERFORM public.create_user_notification(
      NEW."user", 'Welcome bonus credited',
      'Your welcome bonus of ' || pg_catalog.abs(COALESCE(NEW.amount, 0))::text || ' USDT has been credited.',
      '/wallet'
    );
  ELSIF NEW.type = 'admin_adjust' THEN
    PERFORM public.create_user_notification(
      NEW."user", 'Wallet balance adjusted',
      'An administrator made a wallet balance adjustment of ' ||
        pg_catalog.abs(COALESCE(NEW.amount, 0))::text || ' USDT.',
      '/wallet'
    );
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS transactions_notify_wallet_activity ON public.transactions;
CREATE TRIGGER transactions_notify_wallet_activity AFTER INSERT ON public.transactions
FOR EACH ROW WHEN (NEW.type IN ('welcome_bonus', 'admin_adjust'))
EXECUTE FUNCTION public.notify_wallet_transaction_activity();

DO $publication$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
     ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications';
  END IF;
END;
$publication$;
