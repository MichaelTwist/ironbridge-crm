/**
 * Process map checks brought over from the build-from-spec trial (report CRM-REP-002): layout,
 * compare, BPMN export and the step form's rules. The money sums are checked in the database
 * tests (supabase/tests/database/021_process_maps.test.sql).
 */
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, it } from 'vitest';
import { MapStepInput } from './map-schemas';
import { compareMaps, layoutSwimlane, moveWithinLane, toBpmn, type Lane, type Step } from './maps';
import { MAP_FIXTURES } from './maps.fixture';

const kirkgate = MAP_FIXTURES.kirkgate;

describe('swimlane layout (REQ-112.1)', () => {
  it('gives the same picture for the same steps', () => {
    expect(layoutSwimlane(kirkgate.lanes, kirkgate.steps)).toEqual(
      layoutSwimlane(kirkgate.lanes, kirkgate.steps),
    );
  });
  it('puts each step in its lane, in list order, and draws the rework loop back', () => {
    const l = layoutSwimlane(kirkgate.lanes, kirkgate.steps);
    expect(l.placed.map((p) => p.column)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(l.placed.map((p) => p.lane)).toEqual([0, 0, 0, 1, 1, 2, 2, 2, 1, 1]);
    const back = l.arrows.filter((a) => a.back);
    expect(back).toHaveLength(1);
    expect(back[0]!.from.step.id).toBe('k5');
    expect(back[0]!.to.step.id).toBe('k2');
  });
  it('moves a step only within its own lane', () => {
    const moved = moveWithinLane(kirkgate.steps, 'k7', -1);
    expect(moved.map((s) => s.id).slice(5, 7)).toEqual(['k7', 'k6']);
    // k6 is the first step of its lane: moving it earlier does nothing.
    expect(moveWithinLane(kirkgate.steps, 'k6', -1).map((s) => s.id)).toEqual(
      kirkgate.steps.map((s) => s.id),
    );
  });
});

describe('compare (REQ-115, T29)', () => {
  it('finds Wensum’s removed, added and changed steps', () => {
    const asIs = MAP_FIXTURES.wensumAsIs;
    const toBeRaw = MAP_FIXTURES.wensumToBe;
    const toBe = {
      lanes: toBeRaw.lanes,
      steps: toBeRaw.steps.map((s) => ({
        ...s,
        copied_from_step: s.id === 'b-w2b' ? null : s.id.replace('b-', 'a-'),
      })),
    };
    const c = compareMaps(asIs, toBe);
    expect(c.removed.map((s) => s.name)).toEqual(['Re-key the request into the job spreadsheet']);
    expect(c.added.map((s) => s.name)).toEqual([
      'Check the request the web form put in the spreadsheet',
    ]);
    expect(c.changed.map((x) => x.after.name)).toEqual([
      'Plan the route and price it',
      'Send the quote from the template',
    ]);
    expect(c.same).toHaveLength(4);
  });
});

describe('BPMN 2.0 export (REQ-124)', () => {
  const read = async (m: { lanes: Lane[]; steps: Step[] }, title: string) => {
    const moddle = new BpmnModdle();
    const { rootElement, warnings } = await moddle.fromXML(toBpmn(title, m.lanes, m.steps));
    return { rootElement: rootElement as unknown as Record<string, unknown[]>, warnings };
  };
  it('reads back with no warnings: one lane per lane, one node per step, the gateway branches', async () => {
    const { rootElement, warnings } = await read(kirkgate, 'Kirkgate: Order to invoice: as is');
    expect(warnings).toEqual([]);
    const process = (rootElement.rootElements as { $type: string }[]).find(
      (e) => e.$type === 'bpmn:Process',
    ) as unknown as {
      laneSets: { lanes: { name: string; flowNodeRef: { id: string }[] }[] }[];
      flowElements: {
        $type: string;
        id: string;
        name?: string;
        sourceRef?: { name: string };
        targetRef?: { name: string };
      }[];
    };
    const lanes = process.laneSets[0]!.lanes;
    expect(lanes.map((l) => l.name)).toEqual([
      'Shop counter assistant',
      'Office manager',
      'Production lead',
    ]);
    const nodes = process.flowElements.filter((e) => e.$type !== 'bpmn:SequenceFlow');
    expect(nodes).toHaveLength(10);
    const refs = lanes.flatMap((l) => l.flowNodeRef.map((r) => r.id));
    expect(new Set(refs).size).toBe(10);
    expect(nodes[0]!.$type).toBe('bpmn:StartEvent');
    expect(nodes[9]!.$type).toBe('bpmn:EndEvent');
    expect(nodes[4]!.$type).toBe('bpmn:ExclusiveGateway');
    const fromGateway = process.flowElements.filter(
      (e) =>
        e.$type === 'bpmn:SequenceFlow' && e.sourceRef?.name === 'Is the order complete and clear?',
    );
    expect(fromGateway.map((f) => f.name)).toEqual([
      'Yes (80%)',
      'No: phone the customer and take it again (20%)',
    ]);
    expect(fromGateway[1]!.targetRef!.name).toBe('Write the order on the paper pad');
  });
  it('Wensum’s "to be" map: 3 lanes and 7 nodes, no warnings', async () => {
    const { rootElement, warnings } = await read(MAP_FIXTURES.wensumToBe, 'Wensum: to be');
    expect(warnings).toEqual([]);
    const process = (rootElement.rootElements as { $type: string }[]).find(
      (e) => e.$type === 'bpmn:Process',
    ) as unknown as {
      laneSets: { lanes: unknown[] }[];
      flowElements: { $type: string }[];
    };
    expect(process.laneSets[0]!.lanes).toHaveLength(3);
    expect(process.flowElements.filter((e) => e.$type !== 'bpmn:SequenceFlow')).toHaveLength(7);
  });
});

describe('the step form refuses impossible values (REQ-107.3)', () => {
  const ok = {
    id: null,
    lane: 0,
    kind: 'task',
    name: 'Write the order',
    touch_minutes: 6,
    wait_minutes: 0,
    per_month: 120,
    value: 'needed',
    waste_share: 50,
    wastes: ['extra_processing'],
    systems: [],
    personal_data: false,
    pain: null,
    hourly_cost: null,
    auto_repetitive: null,
    auto_rules: null,
    auto_digital: null,
    auto_volume: null,
    measured: false,
    branches: [],
  };
  it('accepts a good step', () => expect(MapStepInput.safeParse(ok).success).toBe(true));
  it.each([
    ['negative touch', { touch_minutes: -1 }],
    ['negative wait', { wait_minutes: -5 }],
    ['negative times a month', { per_month: -1 }],
    ['unknown value', { value: 'useful' }],
    ['unknown waste tag', { wastes: ['delay'] }],
    ['waste share over 100', { waste_share: 120 }],
    ['waste share on an "adds value" step', { value: 'adds' }],
    ['three of four automation ratings', { auto_repetitive: 3, auto_rules: 3, auto_digital: 3 }],
    [
      'an automation rating of 6',
      { auto_repetitive: 6, auto_rules: 3, auto_digital: 3, auto_volume: 3 },
    ],
    [
      'a decision with one branch',
      { kind: 'decision', branches: [{ label: 'Yes', share: 100, to: 1 }] },
    ],
    [
      'a decision adding up to 110%',
      {
        kind: 'decision',
        branches: [
          { label: 'Yes', share: 80, to: 1 },
          { label: 'No', share: 30, to: 0 },
        ],
      },
    ],
  ])('refuses %s', (_l, patch) => {
    const r = MapStepInput.safeParse({ ...ok, ...patch });
    expect(r.success).toBe(false);
  });
});
