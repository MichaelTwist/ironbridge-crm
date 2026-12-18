/**
 * Living process maps (REQ-105 to REQ-126). The step list is the truth: every figure comes from the
 * database's map_figures() (T25 to T27), and the drawings, compare and BPMN file are made from the
 * steps here, the same way every time.
 */

export const WASTES = [
  ['defects', 'Defects'],
  ['overproduction', 'Overproduction'],
  ['waiting', 'Waiting'],
  ['unused_talent', 'Unused talent'],
  ['transport', 'Transport'],
  ['inventory', 'Inventory'],
  ['motion', 'Motion'],
  ['extra_processing', 'Extra processing'],
] as const;
export type Waste = (typeof WASTES)[number][0];
export const WASTE_LABEL = Object.fromEntries(WASTES) as Record<Waste, string>;

export const STEP_KINDS = ['start', 'task', 'decision', 'wait', 'end'] as const;
export type StepKind = (typeof STEP_KINDS)[number];
export const KIND_LABEL: Record<StepKind, string> = {
  start: 'Start',
  task: 'Task',
  decision: 'Decision',
  wait: 'Wait',
  end: 'End',
};
export const VALUES = ['adds', 'needed', 'waste'] as const;
export type StepValue = (typeof VALUES)[number];
export const VALUE_LABEL: Record<StepValue, string> = {
  adds: 'Adds value',
  needed: 'Needed',
  waste: 'Waste',
};
export const MAP_STATUS_LABEL = { draft: 'Draft', checked: 'Checked', published: 'Published' };
export const MAP_KIND_LABEL = { as_is: 'As is', to_be: 'To be' };

export const WORK_TYPES = [
  ['data_entry', 'Typing data in'],
  ['approval', 'Approval'],
  ['reading', 'Reading documents'],
  ['writing', 'Writing'],
  ['searching', 'Looking things up'],
  ['reporting', 'Reporting'],
  ['checking', 'Checking'],
  ['other', 'Other'],
] as const;
export type WorkType = (typeof WORK_TYPES)[number][0];
export const WORK_TYPE_LABEL = Object.fromEntries(WORK_TYPES) as Record<WorkType, string>;

export type Lane = { id: string; name: string; kind: 'role' | 'system'; hourly_cost: number };
export type Branch = { label: string; share: number; to: string };
export type Step = {
  id: string;
  lane_id: string;
  sort: number;
  kind: StepKind;
  name: string;
  touch_minutes: number;
  wait_minutes: number;
  per_month: number;
  value: StepValue;
  waste_share: number | null;
  wastes: string[];
  systems: string[];
  personal_data: boolean;
  pain: string | null;
  hourly_cost: number | null;
  auto_repetitive: number | null;
  auto_rules: number | null;
  auto_digital: number | null;
  auto_volume: number | null;
  measured: boolean;
  source_quote: string | null;
  copied_from_step: string | null;
  branches: Branch[];
  /** What kind of work the step is (REQ-127); the build catalogue matches on it. */
  work_type?: WorkType | null;
};

export type StepFigures = {
  id: string;
  name: string;
  hours_per_month: number;
  cost_per_year_pence: number;
  automation_score: number | null;
  shortlisted: boolean;
  measured: boolean;
};
export type MapFigures = {
  hours_per_month: number;
  cost_per_year_pence: number;
  waste_per_year_pence: number;
  waste_percent: number;
  rework_hours_per_month: number;
  rework_per_year_pence: number;
  lead_time_minutes: number;
  touch_minutes: number;
  wait_minutes: number;
  cycle_efficiency_percent: number;
  handoffs: number;
  shortlist_threshold: number;
  steps: StepFigures[];
};

/** The database returns numerics as strings inside JSON; make every figure a number. */
export function readFigures(raw: unknown): MapFigures {
  const f = raw as Record<string, unknown>;
  const n = (v: unknown) => Number(v ?? 0);
  return {
    hours_per_month: n(f.hours_per_month),
    cost_per_year_pence: n(f.cost_per_year_pence),
    waste_per_year_pence: n(f.waste_per_year_pence),
    waste_percent: n(f.waste_percent),
    rework_hours_per_month: n(f.rework_hours_per_month),
    rework_per_year_pence: n(f.rework_per_year_pence),
    lead_time_minutes: n(f.lead_time_minutes),
    touch_minutes: n(f.touch_minutes),
    wait_minutes: n(f.wait_minutes),
    cycle_efficiency_percent: n(f.cycle_efficiency_percent),
    handoffs: n(f.handoffs),
    shortlist_threshold: n(f.shortlist_threshold),
    steps: ((f.steps as Record<string, unknown>[]) ?? []).map((s) => ({
      id: String(s.id),
      name: String(s.name),
      hours_per_month: n(s.hours_per_month),
      cost_per_year_pence: n(s.cost_per_year_pence),
      automation_score: s.automation_score == null ? null : n(s.automation_score),
      shortlisted: Boolean(s.shortlisted),
      measured: Boolean(s.measured),
    })),
  };
}

/** Minutes as plain words: "45 min", "4 h", "5 days" (a working day is not assumed: 24 h). */
export function minutesLabel(m: number): string {
  if (m === 0) return '0';
  if (m < 120) return `${m} min`;
  if (m < 2880) return `${Math.round((m / 60) * 10) / 10} h`;
  return `${Math.round((m / 1440) * 10) / 10} days`;
}

export function automationScore(
  s: Pick<Step, 'auto_repetitive' | 'auto_rules' | 'auto_digital' | 'auto_volume'>,
) {
  if (
    s.auto_repetitive == null ||
    s.auto_rules == null ||
    s.auto_digital == null ||
    s.auto_volume == null
  )
    return null;
  return s.auto_repetitive + s.auto_rules + s.auto_digital + s.auto_volume;
}

// ---------------------------------------------------------------- compare (REQ-115, T29)

const COMPARED = [
  'name',
  'lane',
  'kind',
  'touch_minutes',
  'wait_minutes',
  'per_month',
  'value',
  'waste_share',
] as const;

export type Comparison = {
  removed: Step[];
  added: Step[];
  changed: { before: Step; after: Step; fields: string[] }[];
  same: Step[];
};

/** Steps are matched by the copy link; lanes are compared by name (each map has its own lanes). */
export function compareMaps(
  asIs: { steps: Step[]; lanes: Lane[] },
  toBe: { steps: Step[]; lanes: Lane[] },
): Comparison {
  const laneName = (lanes: Lane[], id: string) => lanes.find((l) => l.id === id)?.name ?? '';
  const kept = new Map(
    toBe.steps.filter((s) => s.copied_from_step).map((s) => [s.copied_from_step!, s]),
  );
  const out: Comparison = { removed: [], added: [], changed: [], same: [] };
  for (const before of asIs.steps) {
    const after = kept.get(before.id);
    if (!after) {
      out.removed.push(before);
      continue;
    }
    const fields = COMPARED.filter((f) =>
      f === 'lane'
        ? laneName(asIs.lanes, before.lane_id) !== laneName(toBe.lanes, after.lane_id)
        : (before[f] ?? null) !== (after[f] ?? null),
    );
    if (fields.length) out.changed.push({ before, after, fields: [...fields] });
    else out.same.push(after);
  }
  const fromAsIs = new Set(asIs.steps.map((s) => s.id));
  for (const s of toBe.steps)
    if (!s.copied_from_step || !fromAsIs.has(s.copied_from_step)) out.added.push(s);
  return out;
}

// ---------------------------------------------------------------- swimlane layout (REQ-112)

export const LAYOUT = {
  laneHeight: 120,
  laneLabel: 170,
  column: 150,
  boxW: 124,
  boxH: 64,
  pad: 16,
};

export type Placed = { step: Step; lane: number; column: number; x: number; y: number };

/**
 * One column per step in list order, one row per lane: the same steps always give the same drawing.
 * Returns each step's box and the arrows (next step, or each branch of a decision).
 */
export function layoutSwimlane(lanes: Lane[], steps: Step[]) {
  const L = LAYOUT;
  const laneIndex = new Map(lanes.map((l, i) => [l.id, i]));
  const ordered = [...steps].sort((a, b) => a.sort - b.sort);
  const placed: Placed[] = ordered.map((step, column) => {
    const lane = laneIndex.get(step.lane_id) ?? 0;
    return {
      step,
      lane,
      column,
      x: L.laneLabel + L.pad + column * L.column,
      y: lane * L.laneHeight + (L.laneHeight - L.boxH) / 2,
    };
  });
  const byId = new Map(placed.map((p) => [p.step.id, p]));
  const arrows: { from: Placed; to: Placed; label?: string; back: boolean }[] = [];
  placed.forEach((p, i) => {
    if (p.step.kind === 'end') return;
    if (p.step.kind === 'decision' && p.step.branches.length) {
      for (const b of p.step.branches) {
        const to = byId.get(b.to);
        if (to)
          arrows.push({
            from: p,
            to,
            label: `${b.label} (${b.share}%)`,
            back: to.column < p.column,
          });
      }
    } else if (placed[i + 1]) {
      arrows.push({ from: p, to: placed[i + 1]!, back: false });
    }
  });
  return {
    width: L.laneLabel + L.pad * 2 + Math.max(placed.length, 1) * L.column,
    height: Math.max(lanes.length, 1) * L.laneHeight,
    placed,
    arrows,
  };
}

/** Moving a step within its lane (drag in the drawing): swap it with the lane's previous or next step. */
export function moveWithinLane(steps: Step[], stepId: string, direction: -1 | 1): Step[] {
  const ordered = [...steps].sort((a, b) => a.sort - b.sort);
  const i = ordered.findIndex((s) => s.id === stepId);
  if (i < 0) return ordered;
  const lane = ordered[i]!.lane_id;
  let j = i + direction;
  while (j >= 0 && j < ordered.length && ordered[j]!.lane_id !== lane) j += direction;
  if (j < 0 || j >= ordered.length) return ordered;
  const out = [...ordered];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out.map((s, k) => ({ ...s, sort: k }));
}

// ---------------------------------------------------------------- BPMN 2.0 export (REQ-124)

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * A BPMN 2.0 file: one pool (participant) holding one lane per map lane, one flow node per step
 * (start event, end event, exclusive gateway for decisions, intermediate timer event for waits,
 * task otherwise), sequence flows for the path and each branch, and a diagram so modellers draw it.
 */
export function toBpmn(title: string, lanes: Lane[], steps: Step[]): string {
  const { placed, arrows, width, height } = layoutSwimlane(lanes, steps);
  const L = LAYOUT;
  const nid = (s: Step) => `Step_${s.id.replace(/-/g, '')}`;
  const lid = (l: Lane) => `Lane_${l.id.replace(/-/g, '')}`;
  const tag = (k: StepKind) =>
    k === 'start'
      ? 'startEvent'
      : k === 'end'
        ? 'endEvent'
        : k === 'decision'
          ? 'exclusiveGateway'
          : k === 'wait'
            ? 'intermediateCatchEvent'
            : 'task';
  const flows = arrows.map((a, i) => ({ id: `Flow_${i + 1}`, ...a }));
  const incoming = (s: Step) => flows.filter((f) => f.to.step.id === s.id);
  const outgoing = (s: Step) => flows.filter((f) => f.from.step.id === s.id);
  const nodes = placed
    .map(({ step: s }) => {
      const inner = [
        ...incoming(s).map((f) => `<bpmn:incoming>${f.id}</bpmn:incoming>`),
        ...outgoing(s).map((f) => `<bpmn:outgoing>${f.id}</bpmn:outgoing>`),
        s.kind === 'wait' ? '<bpmn:timerEventDefinition />' : '',
      ].join('');
      return `<bpmn:${tag(s.kind)} id="${nid(s)}" name="${xml(s.name)}">${inner}</bpmn:${tag(s.kind)}>`;
    })
    .join('\n      ');
  const flowXml = flows
    .map(
      (f) =>
        `<bpmn:sequenceFlow id="${f.id}" sourceRef="${nid(f.from.step)}" targetRef="${nid(f.to.step)}"${f.label ? ` name="${xml(f.label)}"` : ''} />`,
    )
    .join('\n      ');
  const laneXml = lanes
    .map(
      (l) =>
        `<bpmn:lane id="${lid(l)}" name="${xml(l.name)}">${placed
          .filter((p) => p.step.lane_id === l.id)
          .map((p) => `<bpmn:flowNodeRef>${nid(p.step)}</bpmn:flowNodeRef>`)
          .join('')}</bpmn:lane>`,
    )
    .join('\n        ');
  const size = (k: StepKind) =>
    k === 'task' ? { w: 100, h: 60 } : k === 'decision' ? { w: 50, h: 50 } : { w: 36, h: 36 };
  const shapes = [
    `<bpmndi:BPMNShape id="Pool_di" bpmnElement="Pool_1" isHorizontal="true"><dc:Bounds x="0" y="0" width="${width}" height="${height}" /></bpmndi:BPMNShape>`,
    ...lanes.map(
      (l, i) =>
        `<bpmndi:BPMNShape id="${lid(l)}_di" bpmnElement="${lid(l)}" isHorizontal="true"><dc:Bounds x="30" y="${i * L.laneHeight}" width="${width - 30}" height="${L.laneHeight}" /></bpmndi:BPMNShape>`,
    ),
    ...placed.map((p) => {
      const z = size(p.step.kind);
      const x = p.x + (L.boxW - z.w) / 2;
      const y = p.lane * L.laneHeight + (L.laneHeight - z.h) / 2;
      return `<bpmndi:BPMNShape id="${nid(p.step)}_di" bpmnElement="${nid(p.step)}"><dc:Bounds x="${x}" y="${y}" width="${z.w}" height="${z.h}" /></bpmndi:BPMNShape>`;
    }),
    ...flows.map((f) => {
      const a = { x: f.from.x + L.boxW / 2, y: f.from.lane * L.laneHeight + L.laneHeight / 2 };
      const b = { x: f.to.x + L.boxW / 2, y: f.to.lane * L.laneHeight + L.laneHeight / 2 };
      return `<bpmndi:BPMNEdge id="${f.id}_di" bpmnElement="${f.id}"><di:waypoint x="${a.x}" y="${a.y}" /><di:waypoint x="${b.x}" y="${b.y}" /></bpmndi:BPMNEdge>`;
    }),
  ].join('\n      ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_1" targetNamespace="https://ironbridge.example.com/bpmn" exporter="IronBridge HQ" exporterVersion="1">
  <bpmn:collaboration id="Collaboration_1">
    <bpmn:participant id="Pool_1" name="${xml(title)}" processRef="Process_1" />
  </bpmn:collaboration>
  <bpmn:process id="Process_1" name="${xml(title)}" isExecutable="false">
      <bpmn:laneSet id="LaneSet_1">
        ${laneXml}
      </bpmn:laneSet>
      ${nodes}
      ${flowXml}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Collaboration_1">
      ${shapes}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

/** A file name from a title: "Order to invoice: as is" -> "order-to-invoice-as-is". */
export const fileSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'process-map';
