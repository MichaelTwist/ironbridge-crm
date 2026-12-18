import { describe, expect, it } from 'vitest';
import { portalSummary, portalViewSchema } from './portal';

const raw = {
  organisation: { name: 'Example Client Ltd' },
  first_name: 'Cara',
  framework: { name: 'FORGE', credits_per_hour: '1.00', low_balance_percent: 25 },
  stages: [
    { id: 's2', position: 2, name: 'Order' },
    { id: 's1', position: 1, name: 'Find' },
  ],
  gate_items: [
    { id: 'g1', stage_id: 's1' },
    { id: 'g2', stage_id: 's1' },
    { id: 'g3', stage_id: 's2' },
  ],
  engagements: [
    { id: 'e1', ref: 'ENG-2026-001', title: 'Review', status: 'active', billing_mode: 'fixed' },
  ],
  tasks: [
    {
      id: 't1',
      engagement_id: 'e1',
      stage_id: 's1',
      name: 'Kick-off',
      duration_days: 1,
      percent_complete: 100,
      credits: '1.0',
      completed_on: '2026-12-02',
    },
    {
      id: 't2',
      engagement_id: 'e1',
      stage_id: 's2',
      name: 'Check',
      duration_days: 3,
      percent_complete: 0,
      credits: '2.0',
      completed_on: null,
    },
  ],
  checks: [
    { engagement_id: 'e1', gate_item_id: 'g1' },
    { engagement_id: 'e1', gate_item_id: 'g2' },
  ],
  time: [],
  ledger: [
    {
      id: 'l1',
      kind: 'purchase',
      credits: '10.0',
      occurred_on: '2026-12-01',
      expires_on: '2027-12-01',
    },
  ],
  sessions: [
    { id: 'd2', held_on: '2026-12-10', answers: [{ category: 'process', score: 4 }] },
    { id: 'd1', held_on: '2026-11-01', answers: [{ category: 'process', score: 2 }] },
  ],
  processes: [{ hours_per_month: '10', cost_per_hour_gbp: '20', waste_percent: 50 }],
  compliance: [{ rag: 'red' }, { rag: 'green' }, { rag: 'green' }],
  trials: [{ id: 'r1', title: 'Auto triage', hours_saved_month: '5', gbp_saved_month: '150' }],
  signoffs: [],
};

describe('portalSummary', () => {
  const v = portalViewSchema.parse(raw);

  it('works out prepaid time left from purchases and work started', () => {
    const s = portalSummary(v, '2026-12-14');
    expect(s.balance.bought).toBe(10);
    expect(s.balance.used).toBe(1);
    expect(s.balance.available).toBe(9);
  });

  it("rounds time up to the client's charging unit", () => {
    const timed = portalViewSchema.parse({
      ...raw,
      framework: { ...raw.framework, credit_unit: '0.5' },
      engagements: [{ ...raw.engagements[0], billing_mode: 'time' }],
      time: [
        {
          engagement_id: 'e1',
          task_id: null,
          work_date: '2026-12-10',
          minutes: 20,
          billable: true,
        },
      ],
    });
    expect(portalSummary(timed, '2026-12-14').balance.used).toBe(0.5);
    const whole = portalViewSchema.parse({
      ...raw,
      framework: { ...raw.framework, credit_unit: '1.0' },
      engagements: [{ ...raw.engagements[0], billing_mode: 'time' }],
      time: [
        {
          engagement_id: 'e1',
          task_id: null,
          work_date: '2026-12-10',
          minutes: 20,
          billable: true,
        },
      ],
    });
    expect(portalSummary(whole, '2026-12-14').balance.used).toBe(1);
  });

  it('shows stages in order and lets the client sign off a finished gate only', () => {
    const s = portalSummary(v, '2026-12-14');
    const [find, order] = s.engagements[0]!.stages;
    expect(find!.name).toBe('Find');
    expect(find!.canSign).toBe(true);
    expect(order!.canSign).toBe(false);
  });

  it('follows the latest sign-off event', () => {
    const signed = portalViewSchema.parse({
      ...raw,
      signoffs: [
        {
          engagement_id: 'e1',
          stage_id: 's1',
          kind: 'sign',
          signed_name: 'Cara',
          created_at: '2026-12-11T10:00:00Z',
        },
        {
          engagement_id: 'e1',
          stage_id: 's1',
          kind: 'withdraw',
          signed_name: 'Cara',
          created_at: '2026-12-12T10:00:00Z',
        },
        {
          engagement_id: 'e1',
          stage_id: 's1',
          kind: 'sign',
          signed_name: 'Cara',
          created_at: '2026-12-13T10:00:00Z',
        },
      ],
    });
    const find = portalSummary(signed, '2026-12-14').engagements[0]!.stages[0]!;
    expect(find.signedOff?.at).toBe('2026-12-13T10:00:00Z');
    expect(find.canSign).toBe(false);
  });

  it('adds up value found and saved, and compares Bridge Scores', () => {
    const s = portalSummary(v, '2026-12-14');
    expect(s.wasteGbpYear).toBe(1200);
    expect(s.savedGbpMonth).toBe(150);
    expect(s.compliance).toEqual({ red: 1, amber: 0, green: 2 });
    expect(s.score?.latest.held_on).toBe('2026-12-10');
    expect(s.score?.first?.held_on).toBe('2026-11-01');
  });

  it('refuses rows it does not expect', () => {
    expect(() => portalViewSchema.parse({ ...raw, ledger: [{ id: 'x', kind: 'gift' }] })).toThrow();
  });
});
