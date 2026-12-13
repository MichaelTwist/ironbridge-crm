import { describe, expect, it } from 'vitest';
import { dayIndex, dragResult, ganttScale, groupByStage } from './gantt';

describe('ganttScale', () => {
  it('starts on a Monday before the first date and covers the last', () => {
    const s = ganttScale('2026-12-09', '2027-01-20');
    expect(s.from).toBe('2026-11-30');
    expect(dayIndex(s.from, '2027-01-20')).toBeLessThan(s.days);
    expect(s.weeks[0]).toEqual({ label: '30', x: 0 });
    expect(s.months.map((m) => m.label)).toEqual(['Nov 2026', 'Dec 2026', 'Jan 2027']);
  });

  it('keeps days readable for long and short programmes', () => {
    expect(ganttScale('2026-01-05', '2027-12-31').dayPx).toBe(4);
    expect(ganttScale('2026-12-07', '2026-12-08').dayPx).toBe(28);
  });
});

describe('dragResult', () => {
  // Mon 7 Dec 2026 to Wed 9 Dec 2026 (3 working days).
  const bar = { start: '2026-12-07', finish: '2026-12-09' };
  it('moves the start, snapping a weekend forward to Monday', () => {
    expect(dragResult('move', bar, 2, [])).toEqual({ start_no_earlier_than: '2026-12-09' });
    expect(dragResult('move', bar, 5, [])).toEqual({ start_no_earlier_than: '2026-12-14' });
  });
  it('skips bank holidays when moving', () => {
    expect(dragResult('move', bar, 18, ['2026-12-25', '2026-12-28'])).toEqual({
      start_no_earlier_than: '2026-12-29',
    });
  });
  it('resizes in working days, ignoring the weekend', () => {
    expect(dragResult('resize', bar, 2, [])).toEqual({ duration_days: 5 }); // to Fri 11th
    expect(dragResult('resize', bar, 4, [])).toEqual({ duration_days: 5 }); // Sun 13th → Fri
    expect(dragResult('resize', bar, 5, [])).toEqual({ duration_days: 6 }); // Mon 14th
  });
  it('never shrinks below one day', () => {
    expect(dragResult('resize', bar, -10, [])).toEqual({ duration_days: 1 });
  });
});

describe('groupByStage', () => {
  it('puts tasks under their stage in stage order, unstaged last', () => {
    const stages = {
      a: { id: 's2', name: 'Order', position: 2 },
      b: { id: 's1', name: 'Find', position: 1 },
    } as const;
    const tasks = [{ id: 'x' }, { id: 'a' }, { id: 'b' }, { id: 'a2' }];
    const of = (id: string) =>
      id === 'a' || id === 'a2' ? stages.a : id === 'b' ? stages.b : null;
    const rows = groupByStage(tasks, of);
    expect(rows.map((r) => (r.kind === 'stage' ? `#${r.stage.name}` : r.task.id))).toEqual([
      '#Find',
      'b',
      '#Order',
      'a',
      'a2',
      'x',
    ]);
  });
});
