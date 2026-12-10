import { describe, expect, it } from 'vitest';
import { diaryRange, isDiaryView, layoutDay, rangeTitle } from './diary-view';

describe('diaryRange', () => {
  it('day moves one day at a time', () => {
    const r = diaryRange('day', '2026-12-10');
    expect(r.days).toEqual(['2026-12-10']);
    expect([r.prev, r.next]).toEqual(['2026-12-09', '2026-12-11']);
  });

  it('3 days start on the chosen day and move by three', () => {
    const r = diaryRange('3day', '2026-12-10');
    expect(r.days).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(r.next).toBe('2026-12-13');
    expect(r.to).toBe('2026-12-13');
  });

  it('work week is Monday to Friday', () => {
    const r = diaryRange('workweek', '2026-12-10');
    expect(r.days).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
    expect(r.next).toBe('2026-12-14');
    expect(r.title).toBe('7 – 11 Dec 2026');
  });

  it('week is Monday to Sunday and crosses the year', () => {
    const r = diaryRange('week', '2026-12-31');
    expect(r.days[0]).toBe('2026-12-28');
    expect(r.days[6]).toBe('2027-01-03');
    expect(r.title).toBe('28 Dec 2026 – 3 Jan 2027');
  });

  it('month covers whole weeks and moves by month', () => {
    const r = diaryRange('month', '2026-12-10');
    expect(r.days[0]).toBe('2026-11-30');
    expect(r.days.length % 7).toBe(0);
    expect(r.days).toContain('2026-12-31');
    expect([r.prev, r.next]).toEqual(['2026-11-01', '2027-01-01']);
    expect(r.title).toBe('December 2026');
  });

  it('list shows 30 days', () => {
    expect(diaryRange('list', '2026-12-10').days).toHaveLength(30);
  });

  it('recognises views', () => {
    expect(isDiaryView('workweek')).toBe(true);
    expect(isDiaryView('year')).toBe(false);
  });

  it('titles ranges across months', () => {
    expect(rangeTitle('2026-11-30', '2026-12-04')).toBe('30 Nov – 4 Dec 2026');
  });
});

describe('layoutDay', () => {
  it('gives a lone entry the full width', () => {
    expect(layoutDay([{ id: 'a', start: 540, end: 600 }])).toEqual([
      { id: 'a', start: 540, end: 600, column: 0, columns: 1 },
    ]);
  });

  it('puts overlapping entries side by side and reuses free columns', () => {
    const placed = layoutDay([
      { id: 'a', start: 540, end: 660 },
      { id: 'b', start: 570, end: 600 },
      { id: 'c', start: 600, end: 630 },
      { id: 'd', start: 720, end: 780 },
    ]);
    const by = Object.fromEntries(placed.map((p) => [p.id, [p.column, p.columns]]));
    expect(by).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] });
  });
});
