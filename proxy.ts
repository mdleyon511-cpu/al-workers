import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED = [
  '/dashboard',
  '/advertiser',
  '/find-task',
  '/post-task',
  '/my-task',
  '/withdraw',
  '/wallet',
  '/referral',
  '/add-fund',
  '/profile',
  '/support',
  '/admin',
  '/reset-password'
];

const NO_INDEX_PATHS = [...PROTECTED, '/login', '/signup', '/forgot-password'];
const NO_INDEX_HEADER = 'noindex, nofollow, noarchive';

function matchesPath(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(root + '/');
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        }
      }
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED.some((protectedPath) => matchesPath(path, protectedPath));
  const shouldNoIndex = NO_INDEX_PATHS.some((privatePath) => matchesPath(path, privatePath));

  if (!user && isProtected) {
    const redirect = NextResponse.redirect(new URL('/login', request.url));
    redirect.headers.set('X-Robots-Tag', NO_INDEX_HEADER);
    return redirect;
  }

  // Redirect authenticated visitors from the public homepage before it renders.
  // This prevents the landing page from flashing while the client checks the session.
  if (user && (path === '/' || path === '/login' || path === '/signup')) {
    const redirect = NextResponse.redirect(new URL('/dashboard', request.url));
    redirect.headers.set('X-Robots-Tag', NO_INDEX_HEADER);
    return redirect;
  }

  if (shouldNoIndex) {
    response.headers.set('X-Robots-Tag', NO_INDEX_HEADER);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sitemap[.]xml$|robots[.]txt$|.*[.]html$|.*[.](?:svg|png|jpg|jpeg|gif|webp)$).*)']
};
