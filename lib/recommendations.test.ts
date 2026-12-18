/**
 * "What to build next" rules and Rivet's summary guard (REQ-129 to REQ-134, REQ-137, REQ-141,
 * REQ-142, REQ-147). Built and checked first in the build-from-spec trial (run 3), where the
 * penny-exact figures matched an independent answer key; these pin the rules on small maps.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { templateSummary, usesOnlyListFigures } from './assistant/rec-summary';
import type { Lane, Step } from './maps';
import {
  companyRecommendations,
  easeOf,
  isFixFirst,
  opportunityEffort,
  predictedVsActual,
  reworkWeights,
  roundDiv,
  snapshotContent,
  toBeDraft,
  toBeTouch,
  type BuildType,
  type RecMap,
} from './recommendations';
import { BuildTypeInput, SummaryInput } from './map-schemas';

const bt = (p: Partial<BuildType> & Pick<BuildType, 'key'>): BuildType => ({
  name: p.key,
  client_wording: 'x',
  work_types: [],
  saving_share: 50,
  base_ingots: 5,
  per_step_ingots: 1,
  per_system_ingots: 0,
  min_score: 10,
  min_systems: 0,
  ai: false,
  active: true,
  sort: 10,
  ...p,
});
const catalogue: BuildType[] = [
  bt({
    key: 'fix_first',
    name: 'Fix first',
    saving_share: null,
    base_ingots: 2,
    per_step_ingots: 0.5,
    min_score: 0,
    sort: 0,
  }),
  bt({
    key: 'integration',
    name: 'Integration',
    work_types: ['data_entry'],
    saving_share: 90,
    base_ingots: 10,
    per_system_ingots: 4,
    min_systems: 2,
    sort: 10,
  }),
  bt({
    key: 'document_reading',
    name: 'AI document reading',
    work_types: ['reading'],
    saving_share: 70,
    base_ingots: 8,
    per_system_ingots: 2,
    ai: true,
    sort: 30,
  }),
  bt({
    key: 'entry_checks',
    name: 'Checks',
    work_types: ['checking', 'data_entry'],
    saving_share: 60,
    sort: 70,
  }),
];
const settings = {
  ingotPricePence: 10000,
  creditUnit: 1,
  quickWinMonths: 3,
  biggerBuildMonths: 12,
  shortlistThreshold: 14,
};

const lanes: Lane[] = [
  { id: 'L1', name: 'Clerk', kind: 'role', hourly_cost: 20 },
  { id: 'L2', name: 'Accounts system', kind: 'system', hourly_cost: 0 },
];
let n = 0;
const step = (p: Partial<Step>): Step => ({
  id: `s${++n}`,
  lane_id: 'L1',
  sort: n,
  kind: 'task',
  name: `Step ${n}`,
  touch_minutes: 10,
  wait_minutes: 0,
  per_month: 60,
  value: 'needed',
  waste_share: null,
  wastes: [],
  systems: [],
  personal_data: false,
  pain: null,
  hourly_cost: null,
  auto_repetitive: 4,
  auto_rules: 4,
  auto_digital: 4,
  auto_volume: 4,
  measured: false,
  source_quote: null,
  copied_from_step: null,
  work_type: null,
  branches: [],
  ...p,
});
const map = (steps: Step[], status: RecMap['map']['status'] = 'published'): RecMap => ({
  map: { id: 'M', title: 'P: as is', kind: 'as_is', status },
  process: { id: 'P', name: 'P', company: 'Example Ltd' },
  lanes,
  steps,
});

describe('arithmetic', () => {
  it('rounds once, half away from zero', () => {
    expect(roundDiv(5n, 2n)).toBe(3);
    expect(roundDiv(-5n, 2n)).toBe(-3);
    expect(roundDiv(4n, 3n)).toBe(1);
    expect(toBeTouch(6, 90)).toBe(1); // 0.6 -> 1
    expect(toBeTouch(5, 90)).toBe(1); // 0.5 -> 1
    expect(toBeTouch(4, 90)).toBe(0);
  });
  it('weights steps inside a rework loop by 100% + the loop share (T41)', () => {
    const a = step({ id: 'a', sort: 0 });
    const b = step({ id: 'b', sort: 1 });
    const d = step({
      id: 'd',
      sort: 2,
      kind: 'decision',
      branches: [
        { label: 'Wrong', share: 20, to: 'a' },
        { label: 'Fine', share: 80, to: 'e' },
      ],
    });
    const e = step({ id: 'e', sort: 3 });
    const w = reworkWeights([a, b, d, e]);
    expect([w.get('a'), w.get('b'), w.get('d'), w.get('e')]).toEqual([120, 120, 120, 100]);
  });
  it('labels ease and opportunity effort from Ingots (REQ-147, T48)', () => {
    expect([easeOf(8), easeOf(8.5), easeOf(20), easeOf(20.5)]).toEqual([
      'easy',
      'medium',
      'medium',
      'hard',
    ]);
    expect([4, 4.5, 8, 15, 25, 25.5].map(opportunityEffort)).toEqual([1, 2, 2, 3, 4, 5]);
  });
});

describe('the rules', () => {
  beforeEach(() => {
    n = 0;
  });
  it('only reads checked or published "as is" maps (REQ-129)', () => {
    const s = [step({ work_type: 'reading' })];
    expect(companyRecommendations([map(s, 'draft')], catalogue, settings).list).toEqual([]);
    expect(companyRecommendations([map(s, 'draft')], catalogue, settings).hasMaps).toBe(false);
    expect(
      companyRecommendations([map(s, 'checked')], catalogue, settings).list[0]!.notSignedOff,
    ).toBe(true);
  });
  it('puts waste, and heavy waste that scores low, under Fix first, never a build (REQ-132)', () => {
    expect(isFixFirst(step({ value: 'waste', work_type: 'reading' }), 14)).toBe(true);
    expect(isFixFirst(step({ waste_share: 50, auto_volume: 1 }), 14)).toBe(true); // score 13
    expect(isFixFirst(step({ waste_share: 50 }), 14)).toBe(false); // score 16
    expect(isFixFirst(step({ waste_share: 49, auto_volume: 1 }), 14)).toBe(false);
    const r = companyRecommendations(
      [map([step({ value: 'waste', work_type: 'reading' })])],
      catalogue,
      settings,
    ).list;
    expect(r.map((x) => x.band)).toEqual(['fix_first']);
  });
  it("rounds effort up to the client's charging unit, at least one unit (CRM-DEC-001)", () => {
    // Fix first over 2 steps: 2 + 0.5 x (2 - 1) = 2.5 Ingots before rounding.
    const steps = () => [
      step({ value: 'waste', work_type: 'reading' }),
      step({ value: 'waste', work_type: 'reading' }),
    ];
    const whole = companyRecommendations([map(steps())], catalogue, settings).list[0]!;
    expect(whole.ingots).toBe(3);
    expect(whole.effortPence).toBe(30000);
    const halves = companyRecommendations([map(steps())], catalogue, {
      ...settings,
      creditUnit: 0.5,
    }).list[0]!;
    expect(halves.ingots).toBe(2.5);
    expect(halves.effortPence).toBe(25000);
    const twos = companyRecommendations([map(steps())], catalogue, {
      ...settings,
      creditUnit: 2,
    }).list[0]!;
    expect(twos.ingots).toBe(4);
    expect(twos.effortPence).toBe(40000);
  });
  it('drops typing steps through to checks when they name fewer than 2 systems (T44)', () => {
    const one = companyRecommendations(
      [map([step({ work_type: 'data_entry', systems: ['Sheet'] })])],
      catalogue,
      settings,
    ).list;
    expect(one.map((x) => x.buildType)).toEqual(['entry_checks']);
    const two = companyRecommendations(
      [
        map([
          step({ work_type: 'data_entry', systems: ['Sheet'] }),
          step({ work_type: 'data_entry', lane_id: 'L2' }),
        ]),
      ],
      catalogue,
      settings,
    ).list;
    expect(two.map((x) => x.buildType)).toEqual(['integration']);
    expect(two[0]!.systems).toEqual(['Accounts system', 'Sheet']);
    // 10 + 1 x (2 - 1) + 4 x (2 - 1) = 15 Ingots
    expect(two[0]!.ingots).toBe(15);
  });
  it('ignores steps that score below the minimum or have no work type', () => {
    const r = companyRecommendations(
      [
        map([
          step({
            work_type: 'reading',
            auto_repetitive: null,
            auto_rules: null,
            auto_digital: null,
            auto_volume: null,
          }),
          step({}),
        ]),
      ],
      catalogue,
      settings,
    ).list;
    expect(r).toEqual([]);
  });
  it('works out saving, payback and band; AI with personal data is high risk (REQ-130, REQ-131, REQ-134)', () => {
    // 10 min x 60 a month = 10 h a month x £20 x 12 = £2,400 a year; 70% = £1,680. Effort 8 Ingots = £800.
    const [r] = companyRecommendations(
      [map([step({ work_type: 'reading', personal_data: true })])],
      catalogue,
      settings,
    ).list;
    expect(r!.savingPerYearPence).toBe(168000);
    expect(r!.hoursSavedPerMonth).toBe(7);
    expect(r!.paybackMonths).toBe(5.7);
    expect(r!.risk).toBe('high');
    expect(r!.aiImpactAssessmentNeeded).toBe(true);
    expect(r!.band).toBe('bigger_build');
    expect(r!.fteSaved).toBe(0.05); // 84 h a year / 1,650
    const [cheap] = companyRecommendations(
      [map([step({ work_type: 'reading', per_month: 300 })])],
      catalogue,
      settings,
    ).list;
    expect(cheap!.paybackMonths).toBe(1.1);
    expect(cheap!.band).toBe('quick_win');
  });
  it('calls a saving measured only when measured steps make up half or more of it', () => {
    const r = companyRecommendations(
      [map([step({ work_type: 'reading', measured: true }), step({ work_type: 'reading' })])],
      catalogue,
      settings,
    ).list[0]!;
    expect(r.confidence).toBe('measured');
  });
  it('keeps a dismissal only while the steps behind it are unchanged (REQ-135)', () => {
    const s = step({ work_type: 'reading' });
    const first = companyRecommendations([map([s])], catalogue, settings).list[0]!;
    const d = [
      {
        process_id: 'P',
        build_type: 'document_reading',
        reason: 'Not now',
        signature: first.signature,
      },
    ];
    expect(companyRecommendations([map([s])], catalogue, settings, d).dismissed).toHaveLength(1);
    expect(companyRecommendations([map([s])], catalogue, settings, d).list).toHaveLength(0);
    const changed = { ...s, touch_minutes: 12 };
    expect(companyRecommendations([map([changed])], catalogue, settings, d).list).toHaveLength(1);
  });
  it('changes the company signature when the list changes (REQ-139)', () => {
    const a = companyRecommendations(
      [map([step({ id: 'x', work_type: 'reading' })])],
      catalogue,
      settings,
    );
    const b = companyRecommendations(
      [map([step({ id: 'x', work_type: 'reading', per_month: 61 })])],
      catalogue,
      settings,
    );
    expect(a.signature).not.toBe(b.signature);
  });
  it('drafts the to be map from the build (REQ-137)', () => {
    const m = map([step({ id: 'q', work_type: 'reading', touch_minutes: 6 })]);
    const r = companyRecommendations([m], catalogue, settings).list[0]!;
    const d = toBeDraft(m, r)!;
    expect(d.steps).toEqual([{ id: 'q', name: 'Step 1', toBeTouchMinutes: 2 }]);
    // 4 minutes x 60 = 4 h a month; x £20 x 12 = £960
    expect(d.savingHoursPerMonth).toBe(4);
    expect(d.savingPerYearPence).toBe(96000);
  });
});

describe('predicted against actual (REQ-143)', () => {
  it('suggests a share only with two or more trials, capped at 100%', () => {
    const cat = [bt({ key: 'x', saving_share: 50 }), bt({ key: 'y', saving_share: 90 })];
    const r = predictedVsActual(
      [
        { buildType: 'x', predictedPerYearPence: 100000, actualPerMonthPence: 5000 },
        { buildType: 'x', predictedPerYearPence: 100000, actualPerMonthPence: 10000 },
        { buildType: 'y', predictedPerYearPence: 1000, actualPerMonthPence: 99999 },
      ],
      cat,
    );
    expect(r.find((p) => p.buildType === 'x')!.suggestedSharePercent).toBe(45); // 50 x 180,000 / 200,000
    expect(r.find((p) => p.buildType === 'y')!.suggestedSharePercent).toBeNull();
    const capped = predictedVsActual(
      [
        { buildType: 'y', predictedPerYearPence: 1000, actualPerMonthPence: 1000 },
        { buildType: 'y', predictedPerYearPence: 1000, actualPerMonthPence: 1000 },
      ],
      cat,
    );
    expect(capped[0]!.suggestedSharePercent).toBe(100);
  });
});

describe('what the client sees and what Rivet is sent (REQ-138, REQ-141, REQ-142)', () => {
  beforeEach(() => {
    n = 0;
  });
  it('leaves Ingots and the credit name out of the client snapshot (REQ-058)', () => {
    const list = companyRecommendations(
      [map([step({ work_type: 'reading' })])],
      catalogue,
      settings,
    ).list;
    const c = snapshotContent('Example Ltd', list);
    expect(JSON.stringify(c)).not.toMatch(/ingot/i);
    expect(c.totals.savingPerYearPence).toBe(list[0]!.savingPerYearPence);
  });
  it('drafts the figures-only summary from the list alone, and checks a draft keeps to it', () => {
    const input = {
      company: 'Example Ltd',
      recommendations: [
        {
          band: 'fix_first',
          rank: 1,
          buildName: 'Fix first',
          process: 'Orders',
          savingPerYearPence: 259200,
          paybackMonths: 1.4,
          aiImpactAssessmentNeeded: false,
        },
        {
          band: 'quick_win',
          rank: 1,
          buildName: 'Knowledge assistant',
          process: 'Quotes',
          savingPerYearPence: 403200,
          paybackMonths: 2.4,
          aiImpactAssessmentNeeded: false,
        },
        {
          band: 'bigger_build',
          rank: 1,
          buildName: 'AI drafting',
          process: 'Replies',
          savingPerYearPence: 228000,
          paybackMonths: 2.6,
          aiImpactAssessmentNeeded: true,
        },
      ],
      totals: { savingPerYearPence: 890400, quickWins: 1, fixFirst: 1 },
    };
    const text = templateSummary(input);
    expect(text).toContain('£8,904');
    expect(text).toContain('"Orders"');
    expect(text).toContain('2.4 months');
    expect(text).toContain('AI impact assessment');
    for (const num of text.match(/\d[\d,.]*/g) ?? []) {
      const plain = num.replace(/,/g, '').replace(/\.$/, '');
      const known = ['8904', '2592', '4032', '2280', '2.4'];
      expect(known).toContain(plain);
    }
    expect(usesOnlyListFigures(text, input)).toBe(true);
    expect(usesOnlyListFigures('It could save £4,032.00 a year.', input)).toBe(true);
    expect(usesOnlyListFigures('It could save £5,000 a year.', input)).toBe(false);
  });
});

describe('catalogue form (REQ-128)', () => {
  it('takes Ingots in halves and a share of 1 to 100%', () => {
    const base = {
      name: 'X',
      client_wording: 'Y',
      work_types: ['reading'],
      saving_share: 50,
      base_ingots: 2.5,
      per_step_ingots: 1,
      per_system_ingots: 0,
      min_score: 10,
      min_systems: 0,
      ai: true,
      active: true,
    };
    expect(BuildTypeInput.safeParse(base).success).toBe(true);
    expect(BuildTypeInput.safeParse({ ...base, base_ingots: 2.3 }).success).toBe(false);
    expect(BuildTypeInput.safeParse({ ...base, saving_share: 0 }).success).toBe(false);
    expect(BuildTypeInput.safeParse({ ...base, work_types: ['cooking'] }).success).toBe(false);
  });
});

describe('publishing form (REQ-138)', () => {
  it('accepts a publish with no summary box on the page', async () => {
    expect(SummaryInput.parse({ summary: null }).summary).toBeUndefined();
    expect(SummaryInput.parse({ summary: '  Checked text ' }).summary).toBe('Checked text');
  });
});
