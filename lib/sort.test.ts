import { describe, expect, it } from 'vitest';
import { compareValues, parseSort, sortHref, sortRows } from './sort';

const KEYS = ['name', 'value'] as const;

describe('parseSort', () => {
  it('accepts a known column and direction', () => {
    expect(parseSort({ sort: 'value', dir: 'desc' }, KEYS, { key: 'name', dir: 'asc' })).toEqual({
      key: 'value',
      dir: 'desc',
    });
  });
  it('falls back for an unknown column', () => {
    expect(parseSort({ sort: 'password' }, KEYS, { key: 'name', dir: 'asc' })).toEqual({
      key: 'name',
      dir: 'asc',
    });
  });
});

describe('sortRows', () => {
  const rows = [
    { name: 'ENG-2026-010', value: 500 },
    { name: 'eng-2026-002', value: null },
    { name: 'ENG-2026-001', value: 12000 },
  ];
  it('sorts text naturally, ignoring case', () => {
    expect(sortRows(rows, { key: 'name', dir: 'asc' }, (r, k) => r[k]).map((r) => r.name)).toEqual([
      'ENG-2026-001',
      'eng-2026-002',
      'ENG-2026-010',
    ]);
  });
  it('keeps blanks at the bottom in both directions', () => {
    const v = (dir: 'asc' | 'desc') =>
      sortRows(rows, { key: 'value', dir }, (r, k) => r[k]).map((r) => r.value);
    expect(v('asc')).toEqual([500, 12000, null]);
    expect(v('desc')).toEqual([12000, 500, null]);
  });
  it('compares numbers as numbers', () => {
    expect(compareValues(9, 10)).toBeLessThan(0);
  });
});

describe('sortHref', () => {
  it('keeps filters and flips the direction of the active column', () => {
    const params = { q: 'steel', sort: 'name', dir: 'asc' };
    expect(sortHref('/contacts', params, { key: 'name', dir: 'asc' }, 'name')).toBe(
      '/contacts?q=steel&sort=name&dir=desc',
    );
    expect(sortHref('/contacts', params, { key: 'name', dir: 'asc' }, 'value')).toBe(
      '/contacts?q=steel&sort=value&dir=asc',
    );
  });
});
