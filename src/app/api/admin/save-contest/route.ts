import { after, NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendContestStartTelegramAlert } from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const body = await request.json().catch(() => null) as { pool?: unknown } | null;
  if (!body?.pool || typeof body.pool !== 'object') return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  // The database function enforces the super admin role and locks awarded pools.
  const { data: id, error } = await supabase.rpc('admin_save_contest', { p: body.pool });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  try {
    const { data: pool, error: claimError } = await supabase.rpc('claim_contest_start_alert', { p_id: id });
    if (claimError) console.warn('[contest] alert claim failed:', claimError.message);
    if (pool) after(() => sendContestStartTelegramAlert(pool));
  } catch {
    console.warn('[contest] Telegram alert could not be scheduled.');
  }

  return NextResponse.json({ ok: true });
}
