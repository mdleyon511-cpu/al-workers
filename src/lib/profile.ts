import type { SupabaseClient } from '@supabase/supabase-js';
import { getOrCreateDeviceId } from '@/lib/device';

export const SUPER_ADMIN_EMAIL = 'mdleyon611@gmail.com';

export function isSuperAdminEmail(email?: string | null): boolean {
  return !!email && email.toLowerCase() === SUPER_ADMIN_EMAIL;
}

/** Fire a global event so the Header balance pill refreshes immediately. */
export function notifyBalanceChanged(): void {
  try { window.dispatchEvent(new Event('al-balance')); } catch {}
}

/** Run the 48-hour auto-approval queue in the background on authenticated page loads. */
export function triggerAutoApprovals(supabase: SupabaseClient): void {
  void (async () => {
    try {
      const { data, error } = await supabase.rpc('process_auto_approvals');
      if (error) {
        console.error('[auto-approvals] processing failed:', error.message);
        return;
      }
      if (Number(data || 0) > 0) notifyBalanceChanged();
    } catch (error) {
      console.error('[auto-approvals] processing failed:', error);
    }
  })();
}

function randomUsername(): string {
  return 'user' + Math.floor(100000 + Math.random() * 899999);
}

/** Fetch profile; auto-create the row if missing (Google OAuth users etc.). Never throws. */
export async function ensureProfile(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null }
): Promise<any | null> {
  try {
    const deviceId = getOrCreateDeviceId();
    const registerDeviceAndClaimEligibleBonus = async () => {
      const { error: claimError } = await supabase.rpc('claim_signup_bonus_for_device', { p_device_id: deviceId });
      if (claimError) console.warn('[ensureProfile] device/bonus guard unavailable:', claimError.message);
    };
    const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) {
      await registerDeviceAndClaimEligibleBonus();
      const { data: refreshed } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      return refreshed || data;
    }
    if (error) console.error('[ensureProfile] select error:', error.message, error.code);
    const toInsert = {
      id: user.id,
      email: user.email || '',
      name: 'User',
      username: randomUsername(),
      referral_code: 'AL' + Math.floor(100000 + Math.random() * 899999),
      device_id: deviceId,
      signup_bonus_claimed: true
    };
    const { data: created, error: insertError } = await supabase.from('profiles').insert(toInsert).select().single();
    if (insertError) {
      console.error('[ensureProfile] insert error:', insertError.message, insertError.code);
      return null;
    }
    await registerDeviceAndClaimEligibleBonus();
    const { data: refreshed } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    return refreshed || created;
  } catch (e) {
    console.error('[ensureProfile] failed:', e);
    return null;
  }
}
