import { describe, expect, it } from 'vitest';
import { dayIndex, ganttScale } from './gantt';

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
