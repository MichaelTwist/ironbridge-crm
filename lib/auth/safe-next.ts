/** The signed-in sections of the app. Anything else is never a destination after sign-in. */
export const APP_SECTIONS = [
  'home',
  'diary',
  'contacts',
  'organisations',
  'engagements',
  'enquiries',
  'settings',
  'search',
  'reports',
  'ask',
  'campaigns',
  'marketing',
  'books',
  'pipeline',
  'discovery',
  'time',
  'portal',
] as const;

const SAFE_NEXT = new RegExp(`^/(${APP_SECTIONS.join('|')})(/[A-Za-z0-9._~-]+)*/?$`);

/**
 * Where to go after signing in. Only a plain relative path inside the app is accepted, so a crafted
 * link can't send someone to another site (no scheme, no //, no backslash, no .., no query).
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !SAFE_NEXT.test(value)) return null;
  if (value.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  return value;
}

/** True for a path that only a signed-in user (after two-factor sign-in) may open. */
export function isAppPath(path: string): boolean {
  return APP_SECTIONS.some((s) => path === `/${s}` || path.startsWith(`/${s}/`));
}
