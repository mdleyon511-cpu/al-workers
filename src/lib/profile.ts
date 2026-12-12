import type { SupabaseClient } from '@supabase/supabase-js';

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
    if (error && error.code !== 'PGRST116') console.error(error);
    const toInsert = {
      id: user.id,
      email: user.email || '',
      name: 'User',
      username: randomUsername(),
      referral_code: 'AL' + Math.floor(100000 + Math.random() * 899999)
    };
    const { data: created, error: insertError } = await supabase.from('profiles').insert(toInsert).select().single();
    if (insertError) {
      console.error(insertError);
      return null;
    }
    return created;
  } catch (e) {
    console.error('ensureProfile failed', e);
    return null;
  }
}
