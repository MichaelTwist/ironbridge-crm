import 'server-only';
// Sign-in attempt limits (PR 30, OQ 52). Keys are HMACs of the email, user id or client IP made
// with SIGN_IN_RATE_KEY, a server-only secret, so the database never sees the raw values and
// nobody without the secret can compute a real person's key. Every check fails closed: if the
// limits can't be read, sign-in says "busy" rather than letting the attempt through.
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { supabaseNoSession } from '../supabase/server';

export type ThrottleKind = 'send' | 'code' | 'link' | 'totp';
export type ThrottleKeys = { subject?: string; ip: string };
export type ThrottleVerdict =
  | { allowed: true; retryAfterSeconds: 0 }
  | { allowed: false; reason: 'limited'; retryAfterSeconds: number }
  | { allowed: false; reason: 'busy'; retryAfterSeconds: 0 };
export { CODE_LOCKED_MESSAGE, SIGN_IN_BUSY_MESSAGE, totpLockedMessage } from './messages';
const BUSY = { allowed: false, reason: 'busy', retryAfterSeconds: 0 } as const;

/** An IPv6 address as its /64 network, so cycling through one allocation doesn't reset the limit. */
function ipv6Network(ip: string): string {
  const [head = '', tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right]
    : left;
  return `${groups
    .slice(0, 4)
    .map((g) => g.toLowerCase().replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

/**
 * The client's address, from the first `x-forwarded-for` entry. Vercel sets this header itself,
 * so a client can't spoof it there; behind any other proxy this must be revisited (04 §4). IPv6 is
 * keyed on its /64 network. With no header, every request shares 'local' outside production and
 * 'unknown' in production; anything malformed is 'unknown'.
 */
export function clientIp(
  headers: Headers,
  env: Record<string, string | undefined> = process.env,
): string {
  const raw = headers.get('x-forwarded-for');
  if (raw === null) return env.NODE_ENV === 'production' ? 'unknown' : 'local';
  const first = raw.split(',')[0]!.trim();
  // An IPv4 address written as IPv6 (::ffff:203.0.113.7) is keyed as the IPv4 address.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(first)?.[1];
  if (mapped && isIP(mapped) === 4) return mapped;
  const version = isIP(first);
  if (version === 4) return first;
  if (version === 6) return ipv6Network(first);
  return 'unknown';
}

export function signInRateKey(env: Record<string, string | undefined> = process.env): string {
  const key = env.SIGN_IN_RATE_KEY;
  if (!key || key.length < 32) throw new Error('SIGN_IN_RATE_KEY is missing or too short');
  return key;
}
export function assertSignInRateKey(env: Record<string, string | undefined> = process.env): void {
  if (env.NODE_ENV === 'production') signInRateKey(env);
}
export function throttleKeys(
  input: { kind: ThrottleKind; email?: string; userId?: string; ip: string },
  secret: string = signInRateKey(),
): ThrottleKeys {
  const h = (v: string) => createHmac('sha256', secret).update(`${input.kind}|${v}`).digest('hex');
  let subject: string | undefined;
  if (input.kind === 'send' || input.kind === 'code') {
    if (!input.email) throw new Error('email needed');
    subject = h(input.email.trim().toLowerCase());
  } else if (input.kind === 'totp') {
    if (!input.userId) throw new Error('user id needed');
    subject = h(input.userId);
  }
  return subject ? { subject, ip: h(input.ip) } : { ip: h(input.ip) };
}
/**
 * The token that shows the database a call comes from our server (PR 30 reviews): derived from
 * SIGN_IN_RATE_KEY, so anyone holding only the public key can't use the limits at all. The database keeps
 * its SHA-256 (app.sign_in_secret) and refuses every call without a match, everywhere.
 */
export function rpcToken(secret: string = signInRateKey()): string {
  return createHmac('sha256', secret).update('sign-in-rpc-token').digest('hex');
}

async function call(kind: ThrottleKind, keys: string[], outcome: string): Promise<ThrottleVerdict> {
  try {
    const { data, error } = await supabaseNoSession().rpc('sign_in_throttle', {
      p_token: rpcToken(),
      p_kind: kind,
      p_keys: keys,
      p_outcome: outcome,
    });
    const d = data as { allowed?: unknown; retryAfterSeconds?: unknown } | null;
    if (
      error ||
      !d ||
      typeof d.allowed !== 'boolean' ||
      typeof d.retryAfterSeconds !== 'number' ||
      !Number.isInteger(d.retryAfterSeconds) ||
      d.retryAfterSeconds < 0 ||
      d.retryAfterSeconds > 86_400
    )
      return BUSY;
    return d.allowed
      ? { allowed: true, retryAfterSeconds: 0 }
      : { allowed: false, reason: 'limited', retryAfterSeconds: d.retryAfterSeconds };
  } catch {
    return BUSY;
  }
}
const both = (k: ThrottleKeys) => (k.subject ? [k.subject, k.ip] : [k.ip]);
export const checkThrottle = (kind: ThrottleKind, k: ThrottleKeys) => call(kind, both(k), 'check');
export const recordFailure = (kind: ThrottleKind, k: ThrottleKeys) => call(kind, both(k), 'fail');
/**
 * Checks and counts an attempt in one locked step, before the code is tried: guesses sent at the
 * same moment still count one at a time. A refused attempt isn't counted. Call recordSuccess after
 * a success to clear the email or user count.
 */
export const attemptThrottle = (kind: ThrottleKind, k: ThrottleKeys) =>
  call(kind, both(k), 'attempt');
/**
 * After a success: clears the email or user count and takes back this success's own try from the
 * IP count, so successful sign-ins don't use up an office's shared allowance. Never throws.
 */
export async function recordSuccess(kind: ThrottleKind, k: ThrottleKeys): Promise<void> {
  await call(kind, both(k), 'ok');
}
