/** The sales pipeline: stages, default chances of winning and board totals. Pure, unit-tested. */

export const DEAL_STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
/** The columns on the board: the stages still in play. */
export const OPEN_STAGES = ['lead', 'qualified', 'proposal', 'negotiation'] as const;
export type OpenStage = (typeof OPEN_STAGES)[number];

export const STAGE_NAMES: Record<DealStage, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  proposal: 'Proposal sent',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
};

/** What each stage means, shown under its column. */
export const STAGE_HINTS: Record<OpenStage, string> = {
  lead: 'An enquiry or idea',
  qualified: 'Real need, budget and a decision-maker',
  proposal: 'Quote or proposal sent',
  negotiation: 'Agreeing terms',
};

/** The usual chance of winning at each stage, used when a deal has none of its own. */
export const STAGE_PROBABILITY: Record<DealStage, number> = {
  lead: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

export function isOpen(stage: string): stage is OpenStage {
  return (OPEN_STAGES as readonly string[]).includes(stage);
}

export function chance(deal: { stage: DealStage; probability: number | null }): number {
  if (deal.stage === 'won' || deal.stage === 'lost') return STAGE_PROBABILITY[deal.stage];
  return deal.probability ?? STAGE_PROBABILITY[deal.stage];
}

/** Value times chance, to the penny. */
export function weighted(deal: {
  stage: DealStage;
  probability: number | null;
  value_gbp: number;
}): number {
  return Math.round(deal.value_gbp * chance(deal)) / 100;
}

/** The next or previous open stage, for the arrows on a card; null at either end. */
export function stepStage(stage: DealStage, by: 1 | -1): OpenStage | null {
  if (!isOpen(stage)) return null;
  return OPEN_STAGES[OPEN_STAGES.indexOf(stage) + by] ?? null;
}

export type BoardDeal = {
  id: string;
  stage: DealStage;
  probability: number | null;
  value_gbp: number;
  expected_close: string | null;
};

/** Deals grouped into columns (soonest close first), with each column's total and weighted total. */
export function board<T extends BoardDeal>(deals: T[]) {
  const columns = OPEN_STAGES.map((stage) => {
    const items = deals
      .filter((d) => d.stage === stage)
      .sort((a, b) => (a.expected_close ?? '9999').localeCompare(b.expected_close ?? '9999'));
    const pennies = (f: (d: T) => number) => items.reduce((s, d) => s + Math.round(f(d) * 100), 0);
    return {
      stage,
      items,
      total: pennies((d) => d.value_gbp) / 100,
      weighted: pennies((d) => weighted(d)) / 100,
    };
  });
  return {
    columns,
    total: columns.reduce((s, c) => s + Math.round(c.total * 100), 0) / 100,
    weighted: columns.reduce((s, c) => s + Math.round(c.weighted * 100), 0) / 100,
  };
}
