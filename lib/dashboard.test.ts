import { describe, expect, it } from 'vitest';
import {
  byMonth,
  lastMonths,
  monthLabel,
  paceRag,
  percent,
  rateRag,
  withinDays,
} from './dashboard';

describe('percent and rateRag', () => {
  it('rounds and refuses to divide by nothing', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBeNull();
  });
  it('colours against thresholds', () => {
    expect(rateRag(60, 50, 30)).toBe('green');
    expect(rateRag(40, 50, 30)).toBe('amber');
    expect(rateRag(10, 50, 30)).toBe('red');
    expect(rateRag(null, 50, 30)).toBeUndefined();
  });
});

describe('paceRag', () => {
  const base = { start: '2026-01-01', end: '2026-01-11', today: '2026-01-06' };
  it('compares time gone with work done', () => {
    expect(paceRag({ ...base, done: 50 })).toEqual({ rag: 'green', elapsed: 50 });
    expect(paceRag({ ...base, done: 38 })).toEqual({ rag: 'amber', elapsed: 50 });
    expect(paceRag({ ...base, done: 20 })).toEqual({ rag: 'red', elapsed: 50 });
  });
  it('caps time gone at the ends and needs dates', () => {
    expect(paceRag({ ...base, today: '2025-12-01', done: 0 })).toEqual({
      rag: 'green',
      elapsed: 0,
    });
    expect(paceRag({ ...base, today: '2026-03-01', done: 100 })?.elapsed).toBe(100);
    expect(paceRag({ ...base, end: null, done: 10 })).toBeNull();
  });
});

describe('months', () => {
  it('lists the last months across a year end', () => {
    expect(lastMonths('2026-02-14', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(monthLabel('2025-12')).toBe('Dec');
  });
  it('totals by month to the penny', () => {
    const rows = [
      { d: '2026-01-03', v: 0.1 },
      { d: '2026-01-30', v: 0.2 },
      { d: '2025-11-30', v: 5 },
      { d: null, v: 9 },
    ];
    expect(
      byMonth(
        rows,
        (r) => r.d,
        (r) => r.v,
        ['2025-12', '2026-01'],
      ),
    ).toEqual([
      { month: '2025-12', value: 0 },
      { month: '2026-01', value: 0.3 },
    ]);
  });
  it('checks a recent window', () => {
    expect(withinDays('2026-01-10', '2026-01-10', 7)).toBe(true);
    expect(withinDays('2026-01-03', '2026-01-10', 7)).toBe(false);
    expect(withinDays(null, '2026-01-10', 7)).toBe(false);
  });
});
