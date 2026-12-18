/**
 * "What to build next" (run 3: REQ-127 to REQ-147, docs/REQUIREMENTS.md section M; DECISIONS T39 to
 * T50). Pure functions: given a company's maps, the build catalogue and the settings, work out the
 * recommendations, the same every time.
 *
 * Exactness: every money and hours sum is an integer (BigInt) numerator over a fixed denominator,
 * rounded once at the end, half away from zero (T25).
 *   step weight      = touch minutes x times a month x (100 + rework share %)  ("weighted minutes")
 *   hours a month    = weighted minutes / 6000
 *   pence per year   = weighted minutes x hourly pence x 12 / 6000
 * A share (saving share or waste share, 0 to 100) multiplies by a further 100 in the denominator.
 */
import { roundToUnit } from './credits';
import { automationScore, type Lane, type Step, type WorkType } from './maps';

export type BuildTypeKey = string;

export type BuildType = {
  /** The database row (not needed for the rules). */
  id?: string;
  key: BuildTypeKey;
  name: string;
  client_wording: string;
  work_types: WorkType[];
  /** null only for Fix first. */
  saving_share: number | null;
  base_ingots: number;
  per_step_ingots: number;
  per_system_ingots: number;
  min_score: number;
  min_systems: number;
  ai: boolean;
  active: boolean;
  sort: number;
};

export type RecSettings = {
  ingotPricePence: number;
  /** The client's charging unit (whole Ingots by default): effort is rounded up to it. */
  creditUnit: number;
  quickWinMonths: number;
  biggerBuildMonths: number;
  shortlistThreshold: number;
};

export type RecMap = {
  map: {
    id: string;
    title: string;
    kind: 'as_is' | 'to_be';
    status: 'draft' | 'checked' | 'published';
  };
  process: { id: string; name: string; company: string };
  lanes: Lane[];
  steps: Step[];
};

export type Band = 'fix_first' | 'quick_win' | 'bigger_build' | 'not_yet';
export type Risk = 'low' | 'medium' | 'high';

export const BAND_LABEL: Record<Band, string> = {
  fix_first: 'Fix first',
  quick_win: 'Quick wins',
  bigger_build: 'Bigger builds',
  not_yet: 'Not yet',
};
export const BANDS: Band[] = ['fix_first', 'quick_win', 'bigger_build', 'not_yet'];

export type Recommendation = {
  company: string;
  processId: string;
  process: string;
  mapId: string;
  mapTitle: string;
  buildType: BuildTypeKey;
  buildName: string;
  clientWording: string;
  ai: boolean;
  savingShare: number | null;
  band: Band;
  rank: number;
  stepIds: string[];
  steps: string[];
  systems: string[];
  savingPerYearPence: number;
  hoursSavedPerMonth: number;
  ingots: number;
  effortPence: number;
  paybackMonths: number | null;
  risk: Risk;
  confidence: 'measured' | 'estimated';
  notSignedOff: boolean;
  aiImpactAssessmentNeeded: boolean;
  ease: 'easy' | 'medium' | 'hard';
  fteSaved: number;
  personalData: boolean;
  /** The steps' inputs; a dismissal or snapshot made from different inputs no longer applies. */
  signature: string;
  why: string;
};

export type Dismissal = {
  process_id: string;
  build_type: string;
  reason: string;
  signature: string;
};

// ---------------------------------------------------------------- arithmetic helpers

const B = (n: number) => BigInt(n);

/** n / d rounded half away from zero, as a JS number (both BigInt). */
export function roundDiv(n: bigint, d: bigint): number {
  if (d === 0n) throw new Error('Divide by zero');
  const neg = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (2n * an + ad) / (2n * ad);
  return Number(neg ? -q : q);
}

const pence = (pounds: number) => B(Math.round(pounds * 100));

/** Each step's rework weight: 100 + the share of every loop-back branch whose loop covers it (T41). */
export function reworkWeights(steps: Step[]): Map<string, number> {
  const ordered = [...steps].sort((a, b) => a.sort - b.sort);
  const index = new Map(ordered.map((s, i) => [s.id, i]));
  const weight = new Map(ordered.map((s) => [s.id, 100]));
  ordered.forEach((s, i) => {
    for (const br of s.branches ?? []) {
      const t = index.get(br.to);
      if (t === undefined || t > i) continue;
      for (let k = t; k <= i; k++) {
        const id = ordered[k]!.id;
        weight.set(id, weight.get(id)! + br.share);
      }
    }
  });
  return weight;
}

type StepNums = {
  step: Step;
  /** touch x per month x rework weight: hours = this / 6000 */
  minutes: bigint;
  /** minutes x hourly pence x 12: pence per year = this / 6000 */
  cost: bigint;
  score: number | null;
  laneSystem: string | null;
};

function stepNums(m: RecMap): StepNums[] {
  const weights = reworkWeights(m.steps);
  const lanes = new Map(m.lanes.map((l) => [l.id, l]));
  return [...m.steps]
    .sort((a, b) => a.sort - b.sort)
    .map((s) => {
      const lane = lanes.get(s.lane_id);
      const hourly = pence(s.hourly_cost ?? lane?.hourly_cost ?? 0);
      const minutes = B(s.touch_minutes) * B(s.per_month) * B(weights.get(s.id) ?? 100);
      return {
        step: s,
        minutes,
        cost: minutes * hourly * 12n,
        score: automationScore(s),
        laneSystem: lane?.kind === 'system' ? lane.name : null,
      };
    });
}

function systemsOf(nums: StepNums[]): string[] {
  const set = new Set<string>();
  for (const n of nums) {
    for (const s of n.step.systems ?? []) if (s.trim()) set.add(s);
    if (n.laneSystem) set.add(n.laneSystem);
  }
  return [...set].sort();
}

/** A short, stable fingerprint of a string (FNV-1a, 32-bit, twice with different seeds). */
export function fingerprint(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

function stepSignature(n: StepNums, laneCost: number) {
  const s = n.step;
  return [
    s.id,
    s.kind,
    s.touch_minutes,
    s.per_month,
    s.value,
    s.waste_share ?? '',
    s.work_type ?? '',
    n.score ?? '',
    s.personal_data ? 1 : 0,
    s.measured ? 1 : 0,
    (s.systems ?? []).join('|'),
    s.hourly_cost ?? laneCost,
    String(n.minutes),
  ].join(',');
}

// ---------------------------------------------------------------- the rules

export const ELIGIBLE_KINDS = new Set(['task', 'decision', 'wait']);

/** Fix first: waste steps, and needed steps with 50%+ waste that don't score at the shortlist (REQ-132). */
export function isFixFirst(s: Step, threshold: number): boolean {
  if (!ELIGIBLE_KINDS.has(s.kind)) return false;
  if (s.value === 'waste') return true;
  const score = automationScore(s);
  return (
    s.value === 'needed' && (s.waste_share ?? 0) >= 50 && (score === null || score < threshold)
  );
}

export function opportunityEffort(ingots: number): number {
  if (ingots <= 4) return 1;
  if (ingots <= 8) return 2;
  if (ingots <= 15) return 3;
  if (ingots <= 25) return 4;
  return 5;
}
export const OPPORTUNITY_RISK: Record<Risk, number> = { low: 2, medium: 3, high: 4 };

export function easeOf(ingots: number): Recommendation['ease'] {
  return ingots <= 8 ? 'easy' : ingots <= 20 ? 'medium' : 'hard';
}

const HOURS_A_YEAR_FTE = 1650n;

type Group = { type: BuildType; nums: StepNums[] };

/** Which build type each eligible step goes to on one map (T44). */
function matchSteps(nums: StepNums[], catalogue: BuildType[], threshold: number): Group[] {
  const builds = catalogue
    .filter((t) => t.active && t.key !== 'fix_first')
    .sort((a, b) => a.sort - b.sort);
  const qualifies = (n: StepNums, t: BuildType) =>
    !!n.step.work_type && t.work_types.includes(n.step.work_type) && (n.score ?? 0) >= t.min_score;
  const candidates = nums.filter(
    (n) => ELIGIBLE_KINDS.has(n.step.kind) && !isFixFirst(n.step, threshold) && n.step.work_type,
  );
  const excluded = new Map<StepNums, Set<string>>(candidates.map((n) => [n, new Set()]));
  // Assign, then pool each type with a minimum number of systems; if a pool is short, its steps fall
  // through to their next match. Repeat until nothing moves.
  for (;;) {
    const assigned = new Map<string, StepNums[]>();
    for (const n of candidates) {
      const t = builds.find((b) => !excluded.get(n)!.has(b.key) && qualifies(n, b));
      if (t) assigned.set(t.key, [...(assigned.get(t.key) ?? []), n]);
    }
    let moved = false;
    for (const t of builds) {
      const pool = assigned.get(t.key);
      if (pool && t.min_systems > 0 && systemsOf(pool).length < t.min_systems) {
        for (const n of pool) excluded.get(n)!.add(t.key);
        moved = true;
      }
    }
    if (!moved) {
      return builds
        .filter((t) => assigned.has(t.key))
        .map((t) => ({ type: t, nums: assigned.get(t.key)! }));
    }
  }
}

function whyText(type: BuildType, steps: string[], r: Omit<Recommendation, 'why' | 'rank'>) {
  const list =
    steps.length === 1
      ? `"${steps[0]}"`
      : steps
          .slice(0, -1)
          .map((s) => `"${s}"`)
          .join(', ') + ` and "${steps[steps.length - 1]}"`;
  const money = `£${(r.savingPerYearPence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (type.key === 'fix_first') {
    return `${list} ${steps.length === 1 ? 'is' : 'are'} waste costing about ${money} per year. Change the process before building anything.`;
  }
  const what =
    {
      integration: `the same details are typed into ${r.systems.join(' and ')}`,
      approval_workflow: 'work waits for approval',
      document_reading: 'people read documents to pull out details',
      ai_drafting: 'people write the same kind of message again and again',
      knowledge_assistant: 'people spend time looking things up',
      dashboard: 'reports are put together by hand',
      entry_checks: 'details are typed or checked by hand, where mistakes cause rework',
    }[type.key] ?? `the work matches "${type.name}"`;
  return `In ${list}, ${what}. ${type.name} could save about ${money} per year (${type.saving_share}% of what these steps cost).`;
}

/** The recommendations from one map, before ranking (REQ-129 to REQ-134, REQ-147). */
export function recommendationsForMap(
  m: RecMap,
  catalogue: BuildType[],
  settings: RecSettings,
): Omit<Recommendation, 'rank'>[] {
  if (m.map.kind !== 'as_is' || (m.map.status !== 'checked' && m.map.status !== 'published'))
    return [];
  const nums = stepNums(m);
  const laneCost = new Map(m.lanes.map((l) => [l.id, l.hourly_cost]));
  const groups: Group[] = [];
  const fix = catalogue.find((t) => t.key === 'fix_first');
  const fixNums = nums.filter((n) => isFixFirst(n.step, settings.shortlistThreshold));
  if (fix && fixNums.length) groups.push({ type: fix, nums: fixNums });
  groups.push(...matchSteps(nums, catalogue, settings.shortlistThreshold));

  return groups.map(({ type, nums: g }) => {
    // Numerators over 600,000 (6000 x 100 for the share).
    const shareOf = (n: StepNums) =>
      type.key === 'fix_first'
        ? n.step.value === 'waste'
          ? 100n
          : B(n.step.waste_share ?? 0)
        : B(type.saving_share ?? 0);
    const saving = g.reduce((t, n) => t + n.cost * shareOf(n), 0n);
    const hours = g.reduce((t, n) => t + n.minutes * shareOf(n), 0n);
    const measuredSaving = g
      .filter((n) => n.step.measured)
      .reduce((t, n) => t + n.cost * shareOf(n), 0n);
    const systems = systemsOf(g);
    // Charged in the client's unit, rounded up, never below one unit (CRM-DEC-001: whole Ingots).
    const ingots = roundToUnit(
      Math.max(
        settings.creditUnit,
        type.base_ingots +
          type.per_step_ingots * (g.length - 1) +
          type.per_system_ingots * Math.max(0, systems.length - 1),
      ),
      settings.creditUnit,
    );
    const effortPence = roundDiv(B(Math.round(ingots * 100)) * B(settings.ingotPricePence), 100n);
    const savingPence = roundDiv(saving, 600000n);
    const payback =
      saving > 0n ? roundDiv(B(effortPence) * 12n * 600000n * 10n, saving) / 10 : null;
    const personal = g.some((n) => n.step.personal_data);
    const risk: Risk = type.ai && personal ? 'high' : type.ai || personal ? 'medium' : 'low';
    const band: Band =
      type.key === 'fix_first'
        ? 'fix_first'
        : payback === null
          ? 'not_yet'
          : payback <= settings.quickWinMonths && risk !== 'high'
            ? 'quick_win'
            : payback <= settings.biggerBuildMonths
              ? 'bigger_build'
              : 'not_yet';
    const steps = g.map((n) => n.step.name);
    const base = {
      company: m.process.company,
      processId: m.process.id,
      process: m.process.name,
      mapId: m.map.id,
      mapTitle: m.map.title,
      buildType: type.key,
      buildName: type.name,
      clientWording: type.client_wording,
      ai: type.ai,
      savingShare: type.saving_share,
      band,
      stepIds: g.map((n) => n.step.id),
      steps,
      systems,
      savingPerYearPence: savingPence,
      hoursSavedPerMonth: roundDiv(hours * 100n, 600000n) / 100,
      ingots,
      effortPence,
      paybackMonths: payback,
      risk,
      confidence: (saving > 0n && measuredSaving * 2n >= saving ? 'measured' : 'estimated') as
        'measured' | 'estimated',
      notSignedOff: m.map.status === 'checked',
      aiImpactAssessmentNeeded: risk === 'high',
      ease: easeOf(ingots),
      fteSaved: roundDiv(hours * 12n * 100n, 600000n * HOURS_A_YEAR_FTE) / 100,
      personalData: personal,
      signature: fingerprint(
        [
          type.key,
          type.saving_share ?? '',
          ...g.map((n) => stepSignature(n, laneCost.get(n.step.lane_id) ?? 0)),
        ].join(';'),
      ),
    };
    return { ...base, why: whyText(type, steps, base) };
  });
}

function compareRecs(a: Omit<Recommendation, 'rank'>, b: Omit<Recommendation, 'rank'>): number {
  const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  if (a.band === 'fix_first') {
    return b.savingPerYearPence - a.savingPerYearPence || cmp(a.process, b.process);
  }
  if (a.paybackMonths !== b.paybackMonths) {
    if (a.paybackMonths === null) return 1;
    if (b.paybackMonths === null) return -1;
    return a.paybackMonths - b.paybackMonths;
  }
  return (
    b.savingPerYearPence - a.savingPerYearPence ||
    cmp(a.buildName, b.buildName) ||
    cmp(a.process, b.process)
  );
}

export type CompanyRecommendations = {
  list: Recommendation[];
  dismissed: (Recommendation & { reason: string })[];
  hasMaps: boolean;
  signature: string;
};

/** Every recommendation for one company, ranked per band across its maps, dismissals set aside (T45, T50). */
export function companyRecommendations(
  maps: RecMap[],
  catalogue: BuildType[],
  settings: RecSettings,
  dismissals: Dismissal[] = [],
): CompanyRecommendations {
  const all = maps.flatMap((m) => recommendationsForMap(m, catalogue, settings));
  const dismissedFor = (r: Omit<Recommendation, 'rank'>) =>
    dismissals.find(
      (d) =>
        d.process_id === r.processId && d.build_type === r.buildType && d.signature === r.signature,
    );
  const kept = all.filter((r) => !dismissedFor(r));
  const list: Recommendation[] = [];
  for (const band of BANDS) {
    kept
      .filter((r) => r.band === band)
      .sort(compareRecs)
      .forEach((r, i) => list.push({ ...r, rank: i + 1 }));
  }
  const dismissed = all
    .filter((r) => dismissedFor(r))
    .map((r) => ({ ...r, rank: 0, reason: dismissedFor(r)!.reason }));
  return {
    list,
    dismissed,
    hasMaps: maps.some((m) => m.map.kind === 'as_is' && m.map.status !== 'draft'),
    signature: fingerprint(
      list
        .map(
          (r) =>
            `${r.processId}:${r.buildType}:${r.signature}:${r.band}:${r.rank}:${r.effortPence}:${r.savingPerYearPence}`,
        )
        .join(';'),
    ),
  };
}

// ---------------------------------------------------------------- "Draft the to be map" (REQ-137, T49)

export function toBeTouch(touch: number, share: number): number {
  return roundDiv(B(touch) * B(100 - share), 100n);
}

/** What "Draft the to be map" makes: the new touch minutes and the saving against the "as is" map. */
export function toBeDraft(m: RecMap, r: Pick<Recommendation, 'stepIds' | 'savingShare'>) {
  if (r.savingShare === null) return null;
  const nums = stepNums(m);
  const weights = reworkWeights(m.steps);
  const lanes = new Map(m.lanes.map((l) => [l.id, l]));
  let minutes = 0n;
  let cost = 0n;
  const steps: { id: string; name: string; toBeTouchMinutes: number }[] = [];
  for (const n of nums) {
    if (!r.stepIds.includes(n.step.id)) continue;
    const after = toBeTouch(n.step.touch_minutes, r.savingShare);
    const cut =
      B(n.step.touch_minutes - after) * B(n.step.per_month) * B(weights.get(n.step.id) ?? 100);
    minutes += cut;
    cost += cut * pence(n.step.hourly_cost ?? lanes.get(n.step.lane_id)?.hourly_cost ?? 0) * 12n;
    steps.push({ id: n.step.id, name: n.step.name, toBeTouchMinutes: after });
  }
  return {
    steps,
    savingHoursPerMonth: roundDiv(minutes * 100n, 6000n) / 100,
    savingPerYearPence: roundDiv(cost, 6000n),
  };
}

// ---------------------------------------------------------------- predicted against actual (REQ-143, T47)

export type TrialRow = {
  buildType: string;
  predictedPerYearPence: number;
  actualPerMonthPence: number;
};

export function predictedVsActual(trials: TrialRow[], catalogue: BuildType[]) {
  const keys = [...new Set(trials.map((t) => t.buildType))].sort();
  return keys.map((key) => {
    const rows = trials.filter((t) => t.buildType === key);
    const predicted = rows.reduce((s, t) => s + t.predictedPerYearPence, 0);
    const actual = rows.reduce((s, t) => s + t.actualPerMonthPence * 12, 0);
    const current = catalogue.find((c) => c.key === key)?.saving_share ?? null;
    const suggested =
      rows.length >= 2 && predicted > 0 && current !== null
        ? Math.min(100, roundDiv(B(current) * B(actual), B(predicted)))
        : null;
    return {
      buildType: key,
      trials: rows.length,
      predictedPerYearPence: predicted,
      actualPerYearPence: actual,
      currentSharePercent: current,
      suggestedSharePercent: suggested,
    };
  });
}

// ---------------------------------------------------------------- what the client sees (REQ-138, REQ-140)

/** One recommendation as the client sees it: no Ingots or credit name (REQ-058), effort in £. */
export type ClientRec = Pick<
  Recommendation,
  | 'band'
  | 'rank'
  | 'buildType'
  | 'buildName'
  | 'clientWording'
  | 'process'
  | 'steps'
  | 'systems'
  | 'savingPerYearPence'
  | 'hoursSavedPerMonth'
  | 'effortPence'
  | 'paybackMonths'
  | 'risk'
  | 'confidence'
  | 'notSignedOff'
  | 'aiImpactAssessmentNeeded'
  | 'ease'
  | 'fteSaved'
  | 'why'
>;

export type SnapshotContent = {
  company: string;
  recommendations: ClientRec[];
  totals: {
    savingPerYearPence: number;
    hoursSavedPerMonth: number;
    quickWins: number;
    fixFirst: number;
  };
};

export function snapshotContent(company: string, list: Recommendation[]): SnapshotContent {
  const recommendations: ClientRec[] = list.map((r) => ({
    band: r.band,
    rank: r.rank,
    buildType: r.buildType,
    buildName: r.buildName,
    clientWording: r.clientWording,
    process: r.process,
    steps: r.steps,
    systems: r.systems,
    savingPerYearPence: r.savingPerYearPence,
    hoursSavedPerMonth: r.hoursSavedPerMonth,
    effortPence: r.effortPence,
    paybackMonths: r.paybackMonths,
    risk: r.risk,
    confidence: r.confidence,
    notSignedOff: r.notSignedOff,
    aiImpactAssessmentNeeded: r.aiImpactAssessmentNeeded,
    ease: r.ease,
    fteSaved: r.fteSaved,
    why: r.why,
  }));
  return {
    company,
    recommendations,
    totals: {
      savingPerYearPence: list.reduce((t, r) => t + r.savingPerYearPence, 0),
      hoursSavedPerMonth:
        Math.round(list.reduce((t, r) => t + Math.round(r.hoursSavedPerMonth * 100), 0)) / 100,
      quickWins: list.filter((r) => r.band === 'quick_win').length,
      fixFirst: list.filter((r) => r.band === 'fix_first').length,
    },
  };
}

export function readSnapshot(raw: unknown): SnapshotContent | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<SnapshotContent>;
  if (!Array.isArray(c.recommendations) || !c.totals) return null;
  return c as SnapshotContent;
}
