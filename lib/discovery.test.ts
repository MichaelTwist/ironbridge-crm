import { describe, expect, it } from 'vitest';
import {
  bridgeScore,
  opportunityPriority,
  parseQuestionLines,
  processWasteGbpYear,
  scoreBand,
  suggestedStart,
} from './discovery';

describe('bridgeScore', () => {
  it('averages each category as a percentage and the overall across categories', () => {
    const s = bridgeScore([
      { category: 'process', score: 4 },
      { category: 'process', score: 2 },
      { category: 'compliance', score: 1 },
      { category: 'ai', score: null },
    ]);
    expect(s).toEqual({ process: 75, compliance: 25, ai: null, overall: 50, answered: 3 });
  });
  it('is empty with no answers', () => {
    expect(bridgeScore([]).overall).toBeNull();
    expect(scoreBand(null)).toBe('none');
    expect(scoreBand(39)).toBe('low');
    expect(scoreBand(69)).toBe('fair');
    expect(scoreBand(70)).toBe('good');
  });
});

describe('suggestedStart', () => {
  const base = { ai: 50, answered: 10, overall: 50 };
  it('puts weak compliance first', () => {
    expect(suggestedStart({ ...base, process: 10, compliance: 30 })?.position).toBe(2);
  });
  it('maps processes first when they are the weaker', () => {
    expect(suggestedStart({ ...base, process: 45, compliance: 60 })?.position).toBe(1);
  });
  it('goes to ideas when the base is good', () => {
    expect(suggestedStart({ ...base, process: 80, compliance: 75 })?.position).toBe(3);
  });
  it('says nothing without answers', () => {
    expect(
      suggestedStart({ process: null, compliance: null, ai: null, overall: null, answered: 0 }),
    ).toBeNull();
  });
});

describe('register values', () => {
  it('costs the waste in a process for a year', () => {
    expect(
      processWasteGbpYear({ hours_per_month: 40, cost_per_hour_gbp: 25, waste_percent: 30 }),
    ).toBe(3600);
    expect(
      processWasteGbpYear({ hours_per_month: null, cost_per_hour_gbp: 25, waste_percent: 30 }),
    ).toBeNull();
  });
  it('ranks opportunities by value for effort and risk', () => {
    expect(opportunityPriority({ value_gbp_year: 12000, effort: 2, risk: 1 })).toBe(4000);
    expect(opportunityPriority({ value_gbp_year: 12000, effort: null, risk: 1 })).toBeNull();
  });
});

describe('parseQuestionLines', () => {
  it('reads one question a line with optional guidance', () => {
    expect(parseQuestionLines('Q one? | 0 none; 4 all\n\n  Q two?  \n')).toEqual([
      { body: 'Q one?', guidance: '0 none; 4 all' },
      { body: 'Q two?', guidance: null },
    ]);
  });
});
