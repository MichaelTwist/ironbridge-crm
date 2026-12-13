import { describe, expect, it } from 'vitest';
import {
  deferredAt,
  ingotPeriod,
  monthRange,
  monthsBetween,
  sumPeriods,
  type ValuedEntry,
} from './ingots';

const ledger: ValuedEntry[] = [
  {
    id: 'a',
    kind: 'purchase',
    credits: 10,
    amount_gbp: 900,
    occurred_on: '2026-01-10',
    expires_on: '2027-01-10',
  },
  {
    id: 'b',
    kind: 'adjustment',
    credits: 2,
    amount_gbp: null,
    occurred_on: '2026-02-01',
    expires_on: null,
  },
];

describe('deferredAt', () => {
  it('values unused credits at what was paid for them; free credits are worth nothing', () => {
    expect(deferredAt(ledger, [], '2026-01-31', 100)).toEqual({
      credits: 10,
      value: 900,
      overdrawn: 0,
    });
    const used = [{ date: '2026-01-20', credits: 4, label: 'Work' }];
    expect(deferredAt(ledger, used, '2026-01-31', 100)).toEqual({
      credits: 6,
      value: 540,
      overdrawn: 0,
    });
    expect(deferredAt(ledger, used, '2026-02-28', 100).credits).toBe(8);
    expect(deferredAt(ledger, used, '2026-02-28', 100).value).toBe(540);
  });
  it('ignores anything after the date, and nothing is deferred once credits expire', () => {
    expect(deferredAt(ledger, [], '2025-12-31', 100)).toEqual({
      credits: 0,
      value: 0,
      overdrawn: 0,
    });
    expect(deferredAt(ledger.slice(0, 1), [], '2027-01-11', 100).value).toBe(0);
  });
});

describe('ingotPeriod', () => {
  it('releases deferred income as work is done and as credits expire', () => {
    const usage = [
      { date: '2026-01-20', credits: 4, label: 'Work' },
      { date: '2026-03-05', credits: 1.5, label: 'Work' },
    ];
    const jan = ingotPeriod(ledger.slice(0, 1), usage, '2026-01-01', '2026-01-31', 100);
    expect(jan).toMatchObject({
      openingValue: 0,
      paidIn: 900,
      usedCredits: 4,
      released: 360,
      closingValue: 540,
    });
    const mar = ingotPeriod(ledger.slice(0, 1), usage, '2026-03-01', '2026-03-31', 100);
    expect(mar).toMatchObject({ openingValue: 540, paidIn: 0, released: 135, closingValue: 405 });
    const expiry = ingotPeriod(ledger.slice(0, 1), usage, '2027-01-01', '2027-01-31', 100);
    expect(expiry).toMatchObject({ openingValue: 405, released: 405, closingValue: 0 });
  });
  it('uses the standard credit value when a purchase has no amount', () => {
    const l: ValuedEntry[] = [
      {
        id: 'x',
        kind: 'purchase',
        credits: 3,
        amount_gbp: null,
        occurred_on: '2026-05-01',
        expires_on: null,
      },
    ];
    expect(ingotPeriod(l, [], '2026-05-01', '2026-05-31', 100).paidIn).toBe(300);
  });
  it('adds clients together', () => {
    const p = ingotPeriod(ledger.slice(0, 1), [], '2026-01-01', '2026-01-31', 100);
    expect(sumPeriods([p, p]).closingValue).toBe(1800);
  });
});

describe('months', () => {
  it('lists months across a year end and gives each month its days', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(monthRange('2028-02')).toEqual(['2028-02-01', '2028-02-29']);
  });
});
