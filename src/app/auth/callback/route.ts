import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const requestedNext = searchParams.get('next');

  let destination = new URL('/dashboard', origin);
  if (requestedNext && requestedNext.startsWith('/') && !requestedNext.startsWith('//') && !requestedNext.includes('\\')) {
    const candidate = new URL(requestedNext, origin);
    if (candidate.origin === origin && !candidate.pathname.startsWith('/auth/')) {
      destination = candidate;
    }
  }

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }

  return NextResponse.redirect(destination);
}
