import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const { ilikeTerm, isUuid } = await import('./db');

describe('ilikeTerm', () => {
  it('wraps the term and escapes wildcards', () => {
    expect(ilikeTerm(' 50%_off ')).toBe('%50\\%\\_off%');
  });
  it('neutralises PostgREST filter syntax', () => {
    expect(ilikeTerm('a,b),or(id.eq.1')).toBe('%a b  or id.eq.1%');
  });
  it('limits the length', () => {
    expect(ilikeTerm('x'.repeat(500)).length).toBe(102);
  });
});

describe('isUuid', () => {
  it('accepts uuids only', () => {
    expect(isUuid('30000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('1 or 1=1')).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
