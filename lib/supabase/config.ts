/**
 * Supabase settings shared by the proxy and the server client. No `server-only` import, because
 * the proxy uses it too; it holds nothing secret.
 */

/** Session cookies: unreadable by page scripts, same-site, and HTTPS-only outside development. */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV !== 'development',
  path: '/',
} as const;

export function supabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not set (run `pnpm env:local`)');
  return url;
}

export function supabasePublishableKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key)
    throw new Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set (run `pnpm env:local`)');
  return key;
}

/**
 * The web app acts only as the signed-in user (docs/02 §3). Refuse to run if a secret or service-role
 * key is present in its environment at all, whatever its name.
 */
// The guard has to name what it refuses: these patterns are the only allowed mentions.
const PRIVILEGED_NAME = /service.?role|secret.?key/i;
const PRIVILEGED_VALUE_PREFIX = 'sb_secret_';

export function assertOnlyPublicKeys(env: Record<string, string | undefined> = process.env): void {
  for (const [name, value] of Object.entries(env)) {
    if (PRIVILEGED_NAME.test(name) || (value ?? '').startsWith(PRIVILEGED_VALUE_PREFIX)) {
      throw new Error(
        `Refusing to run: ${name} looks like a privileged key, which the web app must never hold`,
      );
    }
  }
}
