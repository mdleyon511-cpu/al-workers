-- Phase 13: enforce the $0.02 USDT minimum and remove the obsolete,
-- publicly executable seven-argument task-posting RPC.
-- Keeps the current frontend's ten-argument call and existing 10% fee,
-- escrow, balance locking, transaction ledger, and category validation unchanged.

BEGIN;

DROP FUNCTION IF EXISTS public.post_task(
  text, text, text, numeric, integer, boolean, boolean
);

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
  p_category text DEFAULT 'other'::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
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
  IF p_price < 0.02 THEN
    RAISE EXCEPTION 'Minimum task reward is 0.02 USDT';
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
$function$;

REVOKE ALL ON FUNCTION public.post_task(
  text, text, jsonb, numeric, integer, boolean, boolean, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_task(
  text, text, jsonb, numeric, integer, boolean, boolean, text, text, text
) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
