import { describe, expect, it } from 'vitest';
import {
  clientHours,
  creditBalance,
  creditPackDescription,
  creditsForMinutes,
  engagementUsage,
  expiryDate,
  formatMinutes,
  parseDuration,
  roundToUnit,
  stageBurn,
  taskStartedOn,
  type LedgerEntry,
} from './credits';

const buy = (
  id: string,
  date: string,
  credits: number,
  expires: string | null = null,
): LedgerEntry => ({
  id,
  kind: 'purchase',
  credits,
  occurred_on: date,
  expires_on: expires,
});

describe('creditBalance', () => {
  it('takes usage from the oldest purchase first', () => {
    const b = creditBalance(
      [buy('a', '2027-01-01', 15, '2028-01-01'), buy('b', '2027-02-01', 35, '2028-02-01')],
      [{ date: '2027-02-10', credits: 20, label: 'Find' }],
      '2027-03-01',
    );
    expect(b).toMatchObject({ bought: 50, used: 20, available: 30, expired: 0, overdrawn: 0 });
    expect(b.lots.map((l) => [l.id, l.remaining])).toEqual([['b', 30]]);
  });

  it('expires what is left on a purchase after its expiry date', () => {
    const b = creditBalance(
      [buy('a', '2027-01-01', 10, '2027-06-30')],
      [{ date: '2027-02-01', credits: 4, label: 'Time' }],
      '2027-07-01',
    );
    expect(b).toMatchObject({ available: 0, expired: 6, used: 4 });
    expect(b.history.at(-1)).toMatchObject({ label: 'Credits expired', change: -6, balance: 0 });
  });

  it('does not use an expired purchase for later work', () => {
    const b = creditBalance(
      [buy('a', '2027-01-01', 10, '2027-01-31'), buy('b', '2027-03-01', 10, '2028-03-01')],
      [{ date: '2027-03-05', credits: 3, label: 'Time' }],
      '2027-03-10',
    );
    expect(b).toMatchObject({ available: 7, expired: 10 });
  });

  it('shows work done before credit as overdrawn, then covers it from the next purchase', () => {
    const early = creditBalance(
      [],
      [{ date: '2027-01-05', credits: 5, label: 'Find' }],
      '2027-01-10',
    );
    expect(early).toMatchObject({ overdrawn: 5, available: 0, low: true });
    const later = creditBalance(
      [buy('a', '2027-01-20', 15)],
      [{ date: '2027-01-05', credits: 5, label: 'Find' }],
      '2027-01-25',
    );
    expect(later).toMatchObject({ overdrawn: 0, available: 10 });
  });

  it('treats a negative adjustment as usage and a positive one as credit', () => {
    const b = creditBalance(
      [
        buy('a', '2027-01-01', 10),
        {
          id: 'c',
          kind: 'adjustment',
          credits: -2,
          occurred_on: '2027-01-02',
          expires_on: null,
          note: 'Typo',
        },
        { id: 'd', kind: 'adjustment', credits: 1, occurred_on: '2027-01-03', expires_on: null },
      ],
      [],
      '2027-01-04',
    );
    expect(b).toMatchObject({ bought: 11, used: 2, available: 9 });
  });

  it('flags a low balance at the threshold', () => {
    const b = creditBalance(
      [buy('a', '2027-01-01', 20)],
      [{ date: '2027-01-02', credits: 15, label: 'x' }],
      '2027-01-03',
      25,
    );
    expect(b.low).toBe(true);
    const ok = creditBalance(
      [buy('a', '2027-01-01', 20)],
      [{ date: '2027-01-02', credits: 10, label: 'x' }],
      '2027-01-03',
      25,
    );
    expect(ok.low).toBe(false);
  });

  it('keeps a running balance in date order', () => {
    const b = creditBalance(
      [buy('a', '2027-01-01', 15)],
      [{ date: '2027-01-10', credits: 6, label: 'ENG Find' }],
      '2027-02-01',
    );
    expect(b.history.map((h) => h.balance)).toEqual([15, 9]);
  });
});

describe('engagementUsage', () => {
  it('draws a fixed task in full once started', () => {
    expect(
      engagementUsage({
        engagementId: 'e',
        ref: 'ENG-2027-001',
        mode: 'fixed',
        perHour: 1,
        unit: 1,
        tasks: [
          { name: 'Find', credits: 8, startedOn: '2027-01-12' },
          { name: 'Order', credits: 5, startedOn: null },
        ],
        time: [{ work_date: '2027-01-12', minutes: 600, billable: true }],
      }),
    ).toEqual([{ date: '2027-01-12', credits: 8, label: 'ENG-2027-001 Find', engagementId: 'e' }]);
  });

  it('draws billable time by the hour on a time engagement', () => {
    const u = engagementUsage({
      engagementId: 'e',
      ref: 'ENG-2027-002',
      mode: 'time',
      perHour: 1,
      unit: 0.5,
      tasks: [],
      time: [
        { work_date: '2027-01-12', minutes: 90, billable: true },
        { work_date: '2027-01-13', minutes: 60, billable: false },
      ],
    });
    expect(u).toEqual([
      { date: '2027-01-12', credits: 1.5, label: 'ENG-2027-002 time', engagementId: 'e' },
    ]);
  });

  it('rounds each draw up to the client charging unit, with a minimum of one unit', () => {
    const time = engagementUsage({
      engagementId: 'e',
      ref: 'ENG-2027-003',
      mode: 'time',
      perHour: 1,
      unit: 1,
      tasks: [],
      time: [
        { work_date: '2027-01-12', minutes: 20, billable: true },
        { work_date: '2027-01-13', minutes: 90, billable: true },
        { work_date: '2027-01-14', minutes: 120, billable: true },
      ],
    });
    expect(time.map((u) => u.credits)).toEqual([1, 2, 2]);
    const fixed = engagementUsage({
      engagementId: 'e',
      ref: 'ENG-2027-003',
      mode: 'fixed',
      perHour: 1,
      unit: 1,
      tasks: [
        { name: 'Checklist item', credits: 0.5, startedOn: '2027-01-12' },
        { name: 'Free item', credits: 0, startedOn: '2027-01-12' },
      ],
      time: [],
    });
    expect(fixed.map((u) => u.credits)).toEqual([1]);
  });
});

describe('roundToUnit', () => {
  it('rounds up to whole units and never charges part of one', () => {
    expect(roundToUnit(0.3, 1)).toBe(1);
    expect(roundToUnit(1, 1)).toBe(1);
    expect(roundToUnit(1.2, 1)).toBe(2);
    expect(roundToUnit(0.3, 0.5)).toBe(0.5);
    expect(roundToUnit(1.5, 0.5)).toBe(1.5);
    expect(roundToUnit((70 / 60) * 1.5, 0.5)).toBe(2);
    expect(roundToUnit(3, 2)).toBe(4);
    expect(roundToUnit(0, 1)).toBe(0);
    expect(roundToUnit(0.1 + 0.2, 0.1)).toBe(0.3);
  });
});

describe('taskStartedOn', () => {
  it('prefers the first time logged, then completion, then progress today', () => {
    expect(
      taskStartedOn({ percent_complete: 0, completed_on: null }, '2027-01-05', '2027-02-01'),
    ).toBe('2027-01-05');
    expect(
      taskStartedOn({ percent_complete: 100, completed_on: '2027-01-09' }, null, '2027-02-01'),
    ).toBe('2027-01-09');
    expect(taskStartedOn({ percent_complete: 20, completed_on: null }, null, '2027-02-01')).toBe(
      '2027-02-01',
    );
    expect(
      taskStartedOn({ percent_complete: 0, completed_on: null }, null, '2027-02-01'),
    ).toBeNull();
  });
});

describe('helpers', () => {
  it('converts minutes to credits', () => {
    expect(creditsForMinutes(45, 1)).toBe(0.8);
    expect(creditsForMinutes(120, 1.5)).toBe(3);
  });
  it('adds months for expiry, clamping to the month end', () => {
    expect(expiryDate('2027-01-31', 1)).toBe('2027-02-28');
    expect(expiryDate('2027-12-13', 12)).toBe('2028-12-13');
  });
  it('shows a stage running over its weight', () => {
    expect(stageBurn(5, 420, 1)).toEqual({ spent: 7, percent: 140, over: true });
    expect(stageBurn(0, 0, 1)).toEqual({ spent: 0, percent: 0, over: false });
  });
  it('formats and parses durations', () => {
    expect(formatMinutes(90)).toBe('1h 30m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(parseDuration('1.5')).toBe(90);
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('45m')).toBe(45);
    expect(parseDuration('2h')).toBe(120);
    expect(parseDuration('1h 15m')).toBe(75);
    expect(parseDuration('25')).toBeNull();
    expect(parseDuration('abc')).toBeNull();
  });
});

describe('client wording', () => {
  it('shows credits as hours and never the internal name', () => {
    expect(clientHours(12, 1)).toBe('12 hours');
    expect(clientHours(1, 1)).toBe('1 hour');
    expect(clientHours(3, 2)).toBe('1.5 hours');
    const line = creditPackDescription(20, 1, 12);
    expect(line).toBe('Prepaid consultancy time: 20 hours, valid for 12 months from payment');
    expect(line).not.toMatch(/ingot/i);
  });
});
