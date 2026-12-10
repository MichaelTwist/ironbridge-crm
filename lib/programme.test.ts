import { describe, expect, it } from 'vitest';
import { ProgrammeError, schedule, topoOrder, weightedPercent, WorkingDays } from './programme';

const HOLS = ['2026-12-25', '2026-12-28', '2027-01-01'];

describe('WorkingDays', () => {
  const cal = new WorkingDays(HOLS);
  it('skips weekends and bank holidays', () => {
    expect(cal.next('2026-12-12')).toBe('2026-12-14'); // Sat -> Mon
    expect(cal.next('2026-12-25')).toBe('2026-12-29'); // Christmas, weekend, Boxing Day sub
    expect(cal.addDays('2026-12-23', 2)).toBe('2026-12-29');
  });
  it('counts working days', () => {
    expect(cal.count('2026-12-07', '2026-12-14')).toBe(5);
    expect(cal.count('2026-12-14', '2026-12-07')).toBe(-5);
  });
});

describe('schedule', () => {
  it('chains finish-to-start tasks over working days', () => {
    const s = schedule(
      '2026-12-07',
      [
        { id: 'a', durationDays: 3 },
        { id: 'b', durationDays: 2 },
      ],
      [{ pred: 'a', succ: 'b' }],
    );
    expect(s.tasks.get('a')).toMatchObject({ start: '2026-12-07', finish: '2026-12-09' });
    expect(s.tasks.get('b')).toMatchObject({ start: '2026-12-10', finish: '2026-12-11' });
    expect(s.finish).toBe('2026-12-11');
    expect(s.tasks.get('a')!.critical).toBe(true);
  });

  it('finds float on a shorter parallel path', () => {
    const s = schedule(
      '2026-12-07',
      [
        { id: 'a', durationDays: 5 },
        { id: 'b', durationDays: 2 },
        { id: 'm', durationDays: 0 },
      ],
      [
        { pred: 'a', succ: 'm' },
        { pred: 'b', succ: 'm' },
      ],
    );
    expect(s.tasks.get('m')).toMatchObject({ start: '2026-12-11', critical: true });
    expect(s.tasks.get('b')).toMatchObject({ floatDays: 3, critical: false });
    expect(s.tasks.get('b')!.lateFinish).toBe('2026-12-11');
  });

  it('works across Christmas and respects a start-no-earlier-than date and lag', () => {
    const s = schedule(
      '2026-12-21',
      [
        { id: 'a', durationDays: 4 },
        { id: 'b', durationDays: 1, startNoEarlierThan: '2026-12-30' },
        { id: 'c', durationDays: 1 },
      ],
      [{ pred: 'a', succ: 'c', lagDays: 2 }],
      HOLS,
    );
    expect(s.tasks.get('a')).toMatchObject({ start: '2026-12-21', finish: '2026-12-24' });
    expect(s.tasks.get('c')!.start).toBe('2026-12-31'); // 29th next day, +2 lag -> 31st
    expect(s.tasks.get('b')!.start).toBe('2026-12-30');
  });

  it('starts a task the same day as a milestone it follows', () => {
    const s = schedule(
      '2026-12-07',
      [
        { id: 'kick', durationDays: 0 },
        { id: 'work', durationDays: 2 },
      ],
      [{ pred: 'kick', succ: 'work' }],
    );
    expect(s.tasks.get('kick')!.start).toBe('2026-12-07');
    expect(s.tasks.get('work')!.start).toBe('2026-12-07');
  });

  it('refuses a loop and names the tasks in it', () => {
    expect(() =>
      topoOrder(
        ['a', 'b', 'c'],
        [
          { pred: 'a', succ: 'b' },
          { pred: 'b', succ: 'a' },
        ],
      ),
    ).toThrow(ProgrammeError);
    try {
      topoOrder(
        ['a', 'b'],
        [
          { pred: 'a', succ: 'b' },
          { pred: 'b', succ: 'a' },
        ],
      );
    } catch (e) {
      expect((e as ProgrammeError).ids.sort()).toEqual(['a', 'b']);
    }
  });

  it('handles an empty programme', () => {
    expect(schedule('2026-12-07', [], []).finish).toBeNull();
  });
});

describe('schedule invariants (random programmes)', () => {
  it('never starts a successor before its predecessor allows, and always has a critical path', () => {
    let seed = 42;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    const cal = new WorkingDays(HOLS);
    for (let run = 0; run < 200; run++) {
      const n = 1 + rand(12);
      const tasks = Array.from({ length: n }, (_, i) => ({
        id: `t${i}`,
        durationDays: rand(4) === 0 ? 0 : 1 + rand(10),
      }));
      const links = [];
      for (let i = 1; i < n; i++)
        for (let j = 0; j < i; j++)
          if (rand(4) === 0) links.push({ pred: `t${j}`, succ: `t${i}`, lagDays: rand(3) });
      const s = schedule('2026-12-14', tasks, links, HOLS);
      for (const l of links) {
        const p = s.tasks.get(l.pred)!;
        const q = s.tasks.get(l.succ)!;
        expect(q.start >= p.finish).toBe(true);
        expect(cal.count(p.finish, q.start)).toBeGreaterThanOrEqual(l.lagDays);
      }
      const all = [...s.tasks.values()];
      expect(all.every((t) => t.floatDays >= 0 && t.lateStart >= t.start)).toBe(true);
      expect(all.some((t) => t.critical && t.finish === s.finish)).toBe(true);
      expect(all.every((t) => cal.next(t.start) === t.start)).toBe(true);
    }
  });
});

describe('weightedPercent', () => {
  it('weights progress by duration', () => {
    expect(
      weightedPercent([
        { durationDays: 10, percent: 100 },
        { durationDays: 10, percent: 0 },
        { durationDays: 0, percent: 100 },
      ]),
    ).toBe(52);
    expect(weightedPercent([])).toBe(0);
  });
});
