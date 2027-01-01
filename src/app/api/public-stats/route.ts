import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate'
};

function hiddenStats() {
  return NextResponse.json({ enabled: false }, { headers: NO_STORE_HEADERS });
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('get_public_home_stats');

    if (error) {
      console.error('[public-stats] Aggregate query failed:', error.message);
      return hiddenStats();
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== 'object') return hiddenStats();

    const stats = row as Record<string, unknown>;
    const totalUsers = Number(stats.total_users);
    const completedTasks = Number(stats.completed_tasks);
    const totalPaidUsdt = Number(stats.total_paid_usdt);

    if (![totalUsers, completedTasks, totalPaidUsdt].every(Number.isFinite)) {
      return hiddenStats();
    }

    return NextResponse.json({
      enabled: true,
      totalUsers,
      completedTasks,
      totalPaidUsdt
    }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('[public-stats] Request failed:', error);
    return hiddenStats();
  }
}
