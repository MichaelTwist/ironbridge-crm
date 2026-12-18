/**
 * Content Security Policy (04 §7): scripts and styles only from our own origin or carrying this
 * request's nonce. In production there is no 'unsafe-inline' anywhere. In development only,
 * styles allow inline (Next's dev overlay) and scripts allow 'unsafe-eval' (React's overlays).
 */
export function newNonce(): string {
  const bytes = new Uint8Array(18); // 144 bits
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

export function buildCsp(nonce: string, opts: { dev: boolean; supabaseOrigin?: string }): string {
  const { dev } = opts;
  const supabaseOrigin = opts.supabaseOrigin ?? originOf(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Development only: Next's dev overlay injects inline styles. Browsers ignore 'unsafe-inline'
    // next to a nonce, so dev drops the nonce for styles. Production stays nonce-only.
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // Plan item documents go from the browser straight to storage through one-off signed upload
    // links, so production allows that one path on the Supabase origin and nothing else there.
    `connect-src 'self'${
      supabaseOrigin
        ? dev
          ? ` ${supabaseOrigin}`
          : ` ${supabaseOrigin}/storage/v1/object/upload/sign/`
        : ''
    }`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!dev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}
