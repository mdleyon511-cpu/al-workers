import { after, NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendPaymentSentTelegramAlert } from '@/lib/telegram';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Authentication required. Please sign in again.' }, { status: 401 });

  const body = await request.json().catch(() => null) as { id?: unknown; reference?: unknown } | null;
  if (typeof body?.id !== 'string' || typeof body?.reference !== 'string') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const id = body.id;

  // The database function enforces admin permission and the pending -> complete transition.
  const { error } = await supabase.rpc('admin_complete_withdrawal', { p_id: id, p_payment_reference: body.reference });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Claim while the admin session is still available; send after the response.
  try {
    const { data, error: claimError } = await supabase.rpc('claim_withdrawal_alert', { p_id: id });
    if (claimError) console.warn('[withdrawal] alert claim failed:', claimError.message);
    const row = Array.isArray(data) ? data[0] : null;
    if (row) {
      after(() => sendPaymentSentTelegramAlert({
        username: row.username,
        amount: Number(row.amount),
        paymentMethod: row.payment_method,
        reference: row.payment_reference
      }));
    }
  } catch {
    console.warn('[withdrawal] Telegram alert could not be scheduled.');
  }

  return NextResponse.json({ ok: true });
}
