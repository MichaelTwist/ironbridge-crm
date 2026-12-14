import { describe, expect, it } from 'vitest';
import { board, chance, stepStage, weighted } from './pipeline';

describe('chance and weighted value', () => {
  it('uses the stage default unless the deal has its own', () => {
    expect(chance({ stage: 'proposal', probability: null })).toBe(50);
    expect(chance({ stage: 'proposal', probability: 80 })).toBe(80);
    expect(chance({ stage: 'won', probability: 20 })).toBe(100);
    expect(chance({ stage: 'lost', probability: 90 })).toBe(0);
  });
  it('weights value to the penny', () => {
    expect(weighted({ stage: 'qualified', probability: null, value_gbp: 4650 })).toBe(1162.5);
    expect(weighted({ stage: 'lead', probability: 33, value_gbp: 0.1 })).toBe(0.03);
  });
});

describe('stepStage', () => {
  it('moves between the open stages only', () => {
    expect(stepStage('lead', 1)).toBe('qualified');
    expect(stepStage('lead', -1)).toBeNull();
    expect(stepStage('negotiation', 1)).toBeNull();
    expect(stepStage('won', -1)).toBeNull();
  });
});

describe('board', () => {
  it('groups open deals, soonest close first, with totals', () => {
    const b = board([
      { id: 'a', stage: 'lead', probability: null, value_gbp: 1000, expected_close: null },
      { id: 'b', stage: 'lead', probability: null, value_gbp: 500, expected_close: '2027-01-10' },
      {
        id: 'c',
        stage: 'proposal',
        probability: 60,
        value_gbp: 4650,
        expected_close: '2027-02-01',
      },
      { id: 'd', stage: 'won', probability: null, value_gbp: 9999, expected_close: null },
    ]);
    expect(b.columns.map((c) => c.items.map((d) => d.id))).toEqual([['b', 'a'], [], ['c'], []]);
    expect(b.columns[0]?.total).toBe(1500);
    expect(b.columns[0]?.weighted).toBe(150);
    expect(b.total).toBe(6150);
    expect(b.weighted).toBe(2940);
  });
});
