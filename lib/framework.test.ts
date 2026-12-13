import { describe, expect, it } from 'vitest';
import {
  acronym,
  openEnds,
  parseGateLines,
  parseTaskLines,
  planFramework,
  stageStatus,
  type FrameworkStage,
} from './framework';

const stage = (position: number, name: string, withPrevious = false): FrameworkStage => ({
  id: `st${position}`,
  position,
  name,
  summary: null,
  starts_with_previous: withPrevious,
});
const forge = [
  stage(1, 'Find'),
  stage(2, 'Order', true),
  stage(3, 'Reimagine'),
  stage(4, 'Gauge'),
  stage(5, 'Embed'),
];
const tpl = (stageId: string, name: string, days = 1, sort = 1) => ({
  stage_id: stageId,
  name,
  duration_days: days,
  sort_order: sort,
});

describe('planFramework', () => {
  const plan = planFramework(forge, [
    tpl('st1', 'Walk-through', 1, 1),
    tpl('st1', 'Document', 3, 2),
    tpl('st2', 'Compliance check', 2, 1),
    tpl('st3', 'Workshop'),
    tpl('st4', 'Trial', 5),
    tpl('st5', 'Handover'),
  ]);
  const byKey = new Map(plan.map((t) => [t.key, t]));

  it('chains each stage and closes it with a gate milestone', () => {
    expect(byKey.get('s1-t2')!.follows).toEqual(['s1-t1']);
    expect(byKey.get('s1-gate')).toMatchObject({
      name: 'Find gate',
      durationDays: 0,
      follows: ['s1-t2'],
    });
  });

  it('runs a "starts with previous" stage alongside it', () => {
    expect(byKey.get('s1-t1')!.follows).toEqual([]);
    expect(byKey.get('s2-t1')!.follows).toEqual([]);
  });

  it('makes the next stage wait for both parallel gates', () => {
    expect(byKey.get('s3-t1')!.follows).toEqual(['s1-gate', 's2-gate']);
    expect(byKey.get('s4-t1')!.follows).toEqual(['s3-gate']);
  });

  it('carries on from the existing programme', () => {
    const more = planFramework(forge.slice(2), [tpl('st3', 'Workshop')], ['old-1', 'old-2']);
    expect(more[0]!.follows).toEqual(['old-1', 'old-2']);
  });

  it('treats a first stage marked "with previous" as an ordinary start', () => {
    const p = planFramework([stage(2, 'Order', true)], [tpl('st2', 'Check')], ['x']);
    expect(p[0]!.follows).toEqual(['x']);
  });

  it('adds just a gate when a stage has no standard tasks', () => {
    const p = planFramework([stage(1, 'Find')], []);
    expect(p).toEqual([
      { key: 's1-gate', stageId: 'st1', name: 'Find gate', durationDays: 0, follows: [] },
    ]);
  });
});

describe('openEnds', () => {
  it('finds tasks with nothing after them', () => {
    expect(openEnds(['a', 'b', 'c'], [{ predecessor_id: 'a', successor_id: 'b' }])).toEqual([
      'b',
      'c',
    ]);
  });
});

describe('stageStatus', () => {
  it('passes the gate when every item is ticked', () => {
    expect(stageStatus({ gateItems: 3, ticked: 3, taskPercents: [] })).toBe('gate_passed');
  });
  it('is in progress once work or ticks start', () => {
    expect(stageStatus({ gateItems: 3, ticked: 1, taskPercents: [0] })).toBe('in_progress');
    expect(stageStatus({ gateItems: 3, ticked: 0, taskPercents: [20] })).toBe('in_progress');
  });
  it('has not started otherwise, even with no checklist', () => {
    expect(stageStatus({ gateItems: 0, ticked: 0, taskPercents: [0] })).toBe('not_started');
  });
});

describe('acronym', () => {
  it('spells the stage initials in order', () => {
    expect(acronym([...forge].reverse())).toBe('FORGE');
  });
});

describe('parseTaskLines', () => {
  it('reads "name | days", defaulting to one day', () => {
    expect(parseTaskLines('Walk-through | 2\n\n  Review  \nSign-off|0')).toEqual({
      ok: true,
      tasks: [
        { name: 'Walk-through', duration_days: 2 },
        { name: 'Review', duration_days: 1 },
        { name: 'Sign-off', duration_days: 0 },
      ],
    });
  });
  it('explains a bad line', () => {
    expect(parseTaskLines('Fine\nBad | two')).toEqual({
      ok: false,
      error: 'Line 2: days must be a whole number from 0 to 1000',
    });
    expect(parseTaskLines(' | 3')).toMatchObject({ ok: false });
  });
});

describe('parseGateLines', () => {
  it('keeps non-empty lines', () => {
    expect(parseGateLines('One\n\n Two ')).toEqual({ ok: true, items: ['One', 'Two'] });
  });
  it('refuses an over-long item', () => {
    expect(parseGateLines('x'.repeat(201))).toMatchObject({ ok: false });
  });
});
