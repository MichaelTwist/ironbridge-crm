'use server';

import { cookies, headers } from 'next/headers';
import {
  attemptThrottle,
  clientIp,
  recordSuccess,
  throttleKeys,
  type ThrottleKeys,
} from '@/lib/auth/throttle';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { z } from 'zod';
import { safeNext } from '@/lib/auth/safe-next';
import { SESSION_COOKIE_OPTIONS } from '@/lib/supabase/config';
import { supabaseNoSession, supabaseServer } from '@/lib/supabase/server';

// Only the functions below are server actions. Shared helpers live in lib/.

const EMAIL_COOKIE = 'signin_email';
const NEXT_COOKIE = 'signin_next';
const SHORT_LIVED = { ...SESSION_COOKIE_OPTIONS, maxAge: 600 };

const emailSchema = z.string().trim().toLowerCase().email().max(254);
// Supabase lets each project choose a 6 to 10 digit email code (hosted projects send 8).
const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6,10}$/);
const tokenHashSchema = z.string().regex(/^[A-Za-z0-9_-]{1,200}$/);

/** The throttle keys, or null when they can't be made (no key configured): the caller says "busy". */
function keysOrNull(make: () => ThrottleKeys): ThrottleKeys | null {
  try {
    return make();
  } catch {
    return null;
  }
}

function withNext(path: string, next: string | null): string {
  if (!next) return path;
  return `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`;
}

/** Where to land after sign-in: a safe `next` from the form, else the one remembered at request. */
async function landing(fromForm: string | null): Promise<string> {
  const store = await cookies();
  const next = fromForm ?? safeNext(store.get(NEXT_COOKIE)?.value);
  store.delete({ name: EMAIL_COOKIE, path: '/' });
  store.delete({ name: NEXT_COOKIE, path: '/' });
  // The second step comes next: two-factor sign-in, carrying where the person was going.
  return next ? `/mfa?next=${encodeURIComponent(next)}` : '/mfa';
}

/**
 * Sends the link and code. It always gives the same answer in the same time, so it never reveals
 * who has an account: the email is sent after the response (next/server `after`).
 */
export async function requestSignIn(formData: FormData) {
  const next = safeNext(formData.get('next')?.toString());
  const email = emailSchema.safeParse(formData.get('email'));
  if (email.success) {
    const store = await cookies();
    store.set(EMAIL_COOKIE, email.data, SHORT_LIVED);
    if (next) store.set(NEXT_COOKIE, next, SHORT_LIVED);
    else store.delete({ name: NEXT_COOKIE, path: '/' });
    const ip = clientIp(await headers());
    after(async () => {
      let keys: ThrottleKeys;
      try {
        keys = throttleKeys({ kind: 'send', email: email.data, ip });
      } catch {
        return;
      }
      // Counted as it is checked, so sends at the same moment still count one at a time.
      const verdict = await attemptThrottle('send', keys);
      if (!verdict.allowed) return;
      // Errors (unknown address, rate limits) are deliberately not shown to the visitor.
      await supabaseNoSession().auth.signInWithOtp({
        email: email.data,
        options: { shouldCreateUser: false },
      });
    });
  }
  redirect(withNext('/sign-in?sent=1', next));
}

export async function verifyCode(formData: FormData) {
  const next = safeNext(formData.get('next')?.toString());
  const store = await cookies();
  const email = store.get(EMAIL_COOKIE)?.value;
  const code = codeSchema.safeParse(formData.get('code'));
  if (!email || !code.success) redirect(withNext('/sign-in?sent=1&error=code', next));

  const ip = clientIp(await headers());
  const keys = keysOrNull(() => throttleKeys({ kind: 'code', email, ip }));
  if (!keys) redirect(withNext('/sign-in?sent=1&error=busy', next));
  // Counted before the code is tried, so guesses sent at the same moment still count one at a time.
  const verdict = await attemptThrottle('code', keys);
  if (!verdict.allowed)
    redirect(
      withNext(`/sign-in?sent=1&error=${verdict.reason === 'busy' ? 'busy' : 'locked'}`, next),
    );
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.verifyOtp({ email, token: code.data, type: 'email' });
  if (error) redirect(withNext('/sign-in?sent=1&error=code', next));
  await recordSuccess('code', keys);
  redirect(await landing(next));
}

/** "Continue signing in" on the emailed link's page. Only this POST uses up the link. */
export async function confirmLink(formData: FormData) {
  const tokenHash = tokenHashSchema.safeParse(formData.get('token_hash'));
  if (!tokenHash.success) redirect('/sign-in?error=link');

  const ip = clientIp(await headers());
  const keys = keysOrNull(() => throttleKeys({ kind: 'link', ip }));
  if (!keys) redirect('/sign-in?error=busy');
  const verdict = await attemptThrottle('link', keys);
  if (!verdict.allowed)
    redirect(verdict.reason === 'busy' ? '/sign-in?error=busy' : '/sign-in?error=link');
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash.data, type: 'email' });
  if (error) redirect('/sign-in?error=link');
  await recordSuccess('link', keys);
  redirect(await landing(null));
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/sign-in');
}

export async function signOutEverywhere() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: 'global' });
  redirect('/sign-in');
}
