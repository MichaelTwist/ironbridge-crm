import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAppPath, safeNext } from './lib/auth/safe-next';
import { buildCsp, newNonce } from './lib/security/csp';
import { SESSION_COOKIE_OPTIONS, supabasePublishableKey, supabaseUrl } from './lib/supabase/config';

/**
 * Runs before every page request:
 *  1. a fresh CSP nonce and the strict policy (docs/02 §3);
 *  2. refreshes the Supabase session cookies (15-minute access tokens);
 *  3. sends signed-out visitors to sign-in, and keeps signed-in pages out of caches.
 */
function decodable(path: string): boolean {
  try {
    decodeURIComponent(path);
    return true;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const nonce = newNonce();
  const dev = process.env.NODE_ENV === 'development';
  const csp = buildCsp(nonce, { dev });

  const requestHeaders = () => {
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    return headers;
  };
  // An address that can't be percent-decoded would make Next's router throw (a 500). Show the
  // ordinary "Not found" page instead, without touching the session.
  if (!decodable(request.nextUrl.pathname)) {
    const notFound = NextResponse.rewrite(new URL('/not-found', request.url), {
      request: { headers: requestHeaders() },
    });
    notFound.headers.set('Content-Security-Policy', csp);
    return notFound;
  }

  let response = NextResponse.next({ request: { headers: requestHeaders() } });

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request: { headers: requestHeaders() } });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  const path = request.nextUrl.pathname;
  if (isAppPath(path)) {
    if (!data) {
      const signIn = new URL('/sign-in', request.url);
      const next = safeNext(path);
      if (next) signIn.searchParams.set('next', next);
      const redirect = NextResponse.redirect(signIn);
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    }
    // Signed in by email only: the second step (two-factor) first. The database shows nothing
    // to such a session anyway; this sends people to where they can finish signing in.
    if (data.claims.aal !== 'aal2') {
      const mfa = new URL('/mfa', request.url);
      const next = safeNext(path);
      if (next) mfa.searchParams.set('next', next);
      const redirect = NextResponse.redirect(mfa);
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    }
    response.headers.set('Cache-Control', 'private, no-store');
  }
  if (path === '/mfa') response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source:
        '/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
