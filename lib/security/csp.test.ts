import { beforeAll, describe, expect, it, vi } from 'vitest';

// Contract: PR 5 sign-in, "apps/web/lib/security/csp.ts", and PR 6 section 5 (CSP).
// buildCsp(nonce, { dev }) returns the policy; newNonce() returns a fresh base64 nonce.
// PR 6: in development only, style-src allows 'unsafe-inline' for Next's dev overlay. Browsers
// ignore 'unsafe-inline' in a source list that also has a nonce (CSP Level 3), so for it to take
// effect the dev style-src carries no nonce. Production stays nonce-only.

const SUPABASE_URL = 'http://127.0.0.1:54321';
const NONCE = 'dGVzdC1ub25jZS0xMjM0NQ==';

type CspModule = typeof import('./csp');
let csp: CspModule;

beforeAll(async () => {
  // The dev policy adds the Supabase origin to connect-src; it comes from the public URL setting.
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
  csp = await import('./csp');
});

/** Splits a policy into directive name -> source list. */
const parse = (policy: string): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  for (const part of policy.split('; ')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) map.set(name, sources);
  }
  return map;
};

describe('buildCsp in production', () => {
  it('produces exactly the agreed directives, in order', () => {
    expect(csp.buildCsp(NONCE, { dev: false })).toBe(
      [
        "default-src 'self'",
        `script-src 'self' 'nonce-${NONCE}' 'strict-dynamic'`,
        `style-src 'self' 'nonce-${NONCE}'`,
        "img-src 'self' blob: data:",
        "font-src 'self'",
        `connect-src 'self' ${SUPABASE_URL}/storage/v1/object/upload/sign/`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        'upgrade-insecure-requests',
      ].join('; '),
    );
  });

  it("never allows 'unsafe-eval' or 'unsafe-inline'", () => {
    const policy = csp.buildCsp(NONCE, { dev: false });
    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy).not.toContain("'unsafe-inline'");
  });

  it("forbids 'unsafe-inline' in every directive, whatever the nonce", () => {
    for (const nonce of [NONCE, 'AAAAAAAAAAAAAAAAAAAAAAAA', 'z9+/z9+/z9+/z9+/z9+/z9+/']) {
      const directives = parse(csp.buildCsp(nonce, { dev: false }));
      for (const [name, sources] of directives) {
        expect(sources, name).not.toContain("'unsafe-inline'");
      }
    }
  });

  it('lets the browser reach only the signed upload path on the Supabase origin', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: false }));
    expect(directives.get('connect-src')).toEqual([
      "'self'",
      `${SUPABASE_URL}/storage/v1/object/upload/sign/`,
    ]);
  });
});

describe('buildCsp in development', () => {
  it("adds 'unsafe-eval' to script-src only", () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.get('script-src')).toEqual(
      expect.arrayContaining(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'", "'unsafe-eval'"]),
    );
    expect(directives.get('script-src')).toHaveLength(4);
    for (const [name, sources] of directives) {
      if (name !== 'script-src') expect(sources).not.toContain("'unsafe-eval'");
    }
  });

  it("allows 'unsafe-inline' in style-src, and nowhere else", () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.get('style-src')).toContain("'unsafe-inline'");
    for (const [name, sources] of directives) {
      if (name !== 'style-src') expect(sources, name).not.toContain("'unsafe-inline'");
    }
  });

  it("makes 'unsafe-inline' effective: the dev style-src has no nonce or hash", () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.get('style-src')).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it('never allows inline scripts, even in development', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.get('script-src')).not.toContain("'unsafe-inline'");
    expect(directives.get('script-src')).toContain(`'nonce-${NONCE}'`);
  });

  it('adds the Supabase origin to connect-src', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.get('connect-src')).toEqual(["'self'", SUPABASE_URL]);
  });

  it('drops upgrade-insecure-requests so the local http server still works', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.has('upgrade-insecure-requests')).toBe(false);
  });

  it('keeps every other directive the same as production', () => {
    const dev = parse(csp.buildCsp(NONCE, { dev: true }));
    const prod = parse(csp.buildCsp(NONCE, { dev: false }));
    for (const name of [
      'default-src',
      'img-src',
      'font-src',
      'object-src',
      'base-uri',
      'form-action',
      'frame-ancestors',
    ]) {
      expect(dev.get(name), name).toEqual(prod.get(name));
    }
  });
});

describe('the nonce', () => {
  it('appears in script-src and style-src in production', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: false }));
    expect(directives.get('script-src')).toContain(`'nonce-${NONCE}'`);
    expect(directives.get('style-src')).toEqual(["'self'", `'nonce-${NONCE}'`]);
  });

  it('appears in script-src in development', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: true }));
    expect(directives.get('script-src')).toContain(`'nonce-${NONCE}'`);
  });

  it('does not appear in any other directive', () => {
    const directives = parse(csp.buildCsp(NONCE, { dev: false }));
    for (const [name, sources] of directives) {
      if (name === 'script-src' || name === 'style-src') continue;
      expect(sources.join(' '), name).not.toContain(NONCE);
    }
  });
});

describe('newNonce', () => {
  const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

  it('returns base64 carrying at least 128 bits of randomness', () => {
    const nonce = csp.newNonce();
    expect(nonce).toMatch(BASE64);
    expect(Buffer.from(nonce, 'base64').length).toBeGreaterThanOrEqual(16);
  });

  it('returns a different value on every call', () => {
    const seen = new Set(Array.from({ length: 200 }, () => csp.newNonce()));
    expect(seen.size).toBe(200);
  });

  it('produces a nonce that buildCsp embeds unchanged', () => {
    const nonce = csp.newNonce();
    expect(csp.buildCsp(nonce, { dev: false })).toContain(`'nonce-${nonce}'`);
  });
});
