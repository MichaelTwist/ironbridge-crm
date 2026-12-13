import { describe, expect, it } from 'vitest';
import {
  acronym,
  openEnds,
  formatTemplateLines,
  parseTemplateLines,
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
const tpl = (stageId: string, name: string, days = 1, sort = 1, credits = 1) => ({
  stage_id: stageId,
  name,
  duration_days: days,
  sort_order: sort,
  credits,
});
const gate = (stageId: string, body: string, sort = 1) => ({
  id: `g-${stageId}-${sort}`,
  stage_id: stageId,
  body,
  sort_order: sort,
  duration_days: 0,
  credits: 0.5,
});

describe('planFramework', () => {
  const plan = planFramework(
    forge,
    [
      tpl('st1', 'Walk-through', 1, 1),
      tpl('st1', 'Document', 3, 2, 3),
      tpl('st2', 'Compliance check', 2, 1),
      tpl('st3', 'Workshop'),
      tpl('st4', 'Trial', 5),
      tpl('st5', 'Handover'),
    ],
    [],
    [
      gate('st1', 'Processes agreed', 1),
      gate('st1', 'Waste costed', 2),
      gate('st2', 'Fix list agreed'),
    ],
  );
  const byKey = new Map(plan.map((t) => [t.key, t]));

  it('chains each stage and adds its checklist items as sub-tasks after the last task', () => {
    expect(byKey.get('s1-t2')).toMatchObject({ follows: ['s1-t1'], credits: 3, gateItemId: null });
    expect(byKey.get('s1-g1')).toMatchObject({
      name: 'Processes agreed',
      durationDays: 0,
      credits: 0.5,
      gateItemId: 'g-st1-1',
      follows: ['s1-t2'],
    });
    expect(byKey.get('s1-g2')!.follows).toEqual(['s1-t2']);
  });

  it('runs a "starts with previous" stage alongside it', () => {
    expect(byKey.get('s1-t1')!.follows).toEqual([]);
    expect(byKey.get('s2-t1')!.follows).toEqual([]);
  });

  it('makes the next stage wait for every checklist item of both parallel stages', () => {
    expect(byKey.get('s3-t1')!.follows).toEqual(['s1-g1', 's1-g2', 's2-g1']);
  });

  it('follows the last task when a stage has no checklist', () => {
    expect(byKey.get('s4-t1')!.follows).toEqual(['s3-t1']);
    expect(byKey.get('s5-t1')!.follows).toEqual(['s4-t1']);
  });

  it('carries on from the existing programme', () => {
    const more = planFramework(forge.slice(2), [tpl('st3', 'Workshop')], ['old-1', 'old-2']);
    expect(more[0]!.follows).toEqual(['old-1', 'old-2']);
  });

  it('treats a first stage marked "with previous" as an ordinary start', () => {
    const p = planFramework([stage(2, 'Order', true)], [tpl('st2', 'Check')], ['x']);
    expect(p[0]!.follows).toEqual(['x']);
  });

  it('adds just the checklist when a stage has no standard tasks', () => {
    const p = planFramework([stage(1, 'Find')], [], [], [gate('st1', 'Agreed')]);
    expect(p).toEqual([
      {
        key: 's1-g1',
        stageId: 'st1',
        name: 'Agreed',
        durationDays: 0,
        credits: 0.5,
        gateItemId: 'g-st1-1',
        follows: [],
      },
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

describe('parseTemplateLines', () => {
  const d = { days: 1, credits: 1 };
  it('reads "name | days | credits", with defaults', () => {
    expect(
      parseTemplateLines('Walk-through | 2 | 1.5\n\n  Review  \nSign-off|0', 'task', d),
    ).toEqual({
      ok: true,
      lines: [
        { name: 'Walk-through', duration_days: 2, credits: 1.5 },
        { name: 'Review', duration_days: 1, credits: 1 },
        { name: 'Sign-off', duration_days: 0, credits: 1 },
      ],
    });
  });
  it('explains a bad line', () => {
    expect(parseTemplateLines('Fine\nBad | two', 'task', d)).toEqual({
      ok: false,
      error: 'Line 2: days must be a whole number from 0 to 1000',
    });
    expect(parseTemplateLines('X | 1 | lots', 'item', d)).toMatchObject({ ok: false });
    expect(parseTemplateLines(' | 3', 'task', d)).toMatchObject({ ok: false });
    expect(parseTemplateLines('x'.repeat(201), 'item', d)).toMatchObject({ ok: false });
  });
  it('round-trips through the Settings format', () => {
    const lines = [{ name: 'A', duration_days: 2, credits: 0.5 }];
    expect(parseTemplateLines(formatTemplateLines(lines), 'task', d)).toEqual({ ok: true, lines });
  });
});
