import type { SupabaseClient } from '@supabase/supabase-js';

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
    const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) return data;
    if (error) console.error('[ensureProfile] select error:', error.message, error.code);
    const toInsert = {
      id: user.id,
      email: user.email || '',
      name: 'User',
      username: randomUsername(),
      referral_code: 'AL' + Math.floor(100000 + Math.random() * 899999)
    };
    const { data: created, error: insertError } = await supabase.from('profiles').insert(toInsert).select().single();
    if (insertError) {
      console.error('[ensureProfile] insert error:', insertError.message, insertError.code);
      return null;
    }
    return created;
  } catch (e) {
    console.error('[ensureProfile] failed:', e);
    return null;
  }
}
