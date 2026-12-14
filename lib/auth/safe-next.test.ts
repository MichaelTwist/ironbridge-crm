import { describe, expect, it } from 'vitest';
import { isAppPath, safeNext } from './safe-next';

describe('safeNext keeps plain paths inside the app', () => {
  it.each([
    '/home',
    '/contacts',
    '/contacts/6f1c2a8e-0000-4000-8000-000000000001',
    '/enquiries',
    '/engagements/new',
    '/diary/',
    '/portal',
    '/time',
  ])('keeps %s', (value) => {
    expect(safeNext(value)).toBe(value);
  });
});

describe('safeNext rejects anything that could leave the app', () => {
  it.each([
    ['an absolute URL', 'https://evil.example/home'],
    ['a protocol-relative URL', '//evil.example/home'],
    ['a backslash path', '/\\evil'],
    ['a backslash inside a path', '/contacts\\evil.example'],
    ['a parent-directory hop', '/contacts/../sign-in'],
    ['an encoded parent-directory hop', '/contacts/%2e%2e/x'],
    ['a query string', '/home?x=1'],
    ['a fragment', '/home#top'],
    ['a page outside the app', '/sign-in'],
    ['an unknown section', '/admin'],
    ['a section-like prefix', '/homeless'],
    ['empty', ''],
  ])('rejects %s', (_label, value) => {
    expect(safeNext(value)).toBeNull();
  });

  it('rejects null and undefined', () => {
    expect(safeNext(null)).toBeNull();
    expect(safeNext(undefined)).toBeNull();
  });
});

describe('isAppPath', () => {
  it('covers every signed-in section and nothing else', () => {
    expect(isAppPath('/home')).toBe(true);
    expect(isAppPath('/contacts/abc')).toBe(true);
    expect(isAppPath('/diary/new')).toBe(true);
    expect(isAppPath('/sign-in')).toBe(false);
    expect(isAppPath('/mfa')).toBe(false);
    expect(isAppPath('/homeless')).toBe(false);
    expect(isAppPath('/')).toBe(false);
  });
});
