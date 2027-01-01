-- Allow the super-admin override and delegated platform_settings administrators
-- to control the public homepage statistics visibility switch.

BEGIN;

DROP POLICY IF EXISTS "Platform admins can update public stats visibility"
  ON public.settings;

CREATE POLICY "Platform admins can update public stats visibility"
  ON public.settings
  FOR UPDATE
  TO authenticated
  USING (
    key = 'show_public_stats'
    AND (public.is_admin_safe() OR public.can('platform_settings'))
  )
  WITH CHECK (
    key = 'show_public_stats'
    AND (public.is_admin_safe() OR public.can('platform_settings'))
  );

COMMIT;
