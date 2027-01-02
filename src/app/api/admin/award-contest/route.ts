import { after, NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendContestWinnersTelegramAlert } from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const body = await request.json().catch(() => null) as { id?: unknown; winners?: unknown } | null;
  if (typeof body?.id !== 'string' || !Array.isArray(body.winners)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  // Admin role, locking and one-time payment are enforced inside the database function.
  const { data, error } = await supabase.rpc('admin_award_contest', { p_id: body.id, p_winners: body.winners });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  after(() => sendContestWinnersTelegramAlert(data.title, data.winners));
  return NextResponse.json({ ok: true });
}
