import { after, NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendNewDepositTelegramAlert } from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Authentication required. Please sign in again.' }, { status: 401 });

  const body = await request.json().catch(() => null) as { id?: unknown; note?: unknown } | null;
  if (typeof body?.id !== 'string' || typeof body?.note !== 'string') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const id = body.id;

  // The database function enforces admin permission and the pending -> verified transition.
  const { error } = await supabase.rpc('admin_verify_add_fund', { p_id: id, p_review_note: body.note });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Claim while the admin session is still available; send after the response.
  try {
    const { data, error: claimError } = await supabase.rpc('claim_deposit_alert', { p_id: id });
    if (claimError) console.warn('[deposit] alert claim failed:', claimError.message);
    const row = Array.isArray(data) ? data[0] : null;
    if (row) {
      after(() => sendNewDepositTelegramAlert({
        username: row.username,
        amount: Number(row.amount),
        paymentMethod: row.payment_method,
        reference: row.payment_reference
      }));
    }
  } catch {
    console.warn('[deposit] Telegram alert could not be scheduled.');
  }

  return NextResponse.json({ ok: true });
}
