/**
 * Discovery and client registers: the Bridge Score, where to start, and the pound values in the
 * registers. Pure functions, unit-tested.
 *
 * Bridge Score: each question is scored 0 (nothing in place) to 4 (fully in place). A category's
 * score is its average as a percentage (0-100); unanswered questions are left out. The overall
 * score is the average of the categories that have answers, so one thin category can't hide.
 */

export const CATEGORIES = ['process', 'compliance', 'ai'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  process: 'Processes',
  compliance: 'Compliance',
  ai: 'AI readiness',
};

export type BridgeScore = Record<Category, number | null> & {
  overall: number | null;
  answered: number;
};

export function bridgeScore(answers: { category: string; score: number | null }[]): BridgeScore {
  const out = {
    process: null,
    compliance: null,
    ai: null,
    overall: null,
    answered: 0,
  } as BridgeScore;
  const parts: number[] = [];
  for (const c of CATEGORIES) {
    const scores = answers
      .filter((a) => a.category === c && a.score !== null)
      .map((a) => a.score as number);
    out.answered += scores.length;
    if (scores.length) {
      out[c] = Math.round((scores.reduce((s, x) => s + x, 0) / (scores.length * 4)) * 100);
      parts.push(out[c]!);
    }
  }
  if (parts.length) out.overall = Math.round(parts.reduce((s, x) => s + x, 0) / parts.length);
  return out;
}

/** A word for a score, for people rather than auditors. */
export function scoreBand(score: number | null): 'none' | 'low' | 'fair' | 'good' {
  if (score === null) return 'none';
  return score < 40 ? 'low' : score < 70 ? 'fair' : 'good';
}

/**
 * Where to start. Compliance below 40 comes first (an unsafe base stops a trial); otherwise
 * the weakest of processes and compliance; if both are good, go straight to AI ideas. The result
 * names a framework stage by position (FORGE: 1 Find, 2 Order, 3 Reimagine).
 */
export function suggestedStart(s: BridgeScore): { position: number; reason: string } | null {
  if (s.overall === null) return null;
  if (s.compliance !== null && s.compliance < 40)
    return {
      position: 2,
      reason: 'Compliance is weak: put the basics right before any trial uses their data.',
    };
  const p = s.process ?? 100;
  const c = s.compliance ?? 100;
  if (p < 70 || c < 70)
    return p <= c
      ? {
          position: 1,
          reason: 'Processes are not written down or measured yet: start by mapping them.',
        }
      : { position: 2, reason: 'Processes are in fair shape; compliance needs work first.' };
  return {
    position: 3,
    reason: 'Processes and compliance are in good shape: go straight to finding AI opportunities.',
  };
}

/**
 * The yearly cost of the waste in a process: the published "as is" map's own figure when there is
 * one, otherwise hours a month × cost an hour × waste% × 12.
 */
export function processWasteGbpYear(p: {
  hours_per_month: number | null;
  cost_per_hour_gbp: number | null;
  waste_percent: number | null;
  map_waste_gbp_year?: number | null;
}): number | null {
  if (p.map_waste_gbp_year !== undefined && p.map_waste_gbp_year !== null)
    return Math.round(p.map_waste_gbp_year);
  if (p.hours_per_month === null || p.cost_per_hour_gbp === null || p.waste_percent === null)
    return null;
  return Math.round(p.hours_per_month * p.cost_per_hour_gbp * (p.waste_percent / 100) * 12);
}

/**
 * Priority of an AI opportunity: value for the effort and risk. Value in £ per year divided by
 * (effort + risk), each 1 to 5. Higher is better; null when anything is missing.
 */
export function opportunityPriority(o: {
  value_gbp_year: number | null;
  effort: number | null;
  risk: number | null;
}): number | null {
  if (o.value_gbp_year === null || o.effort === null || o.risk === null) return null;
  return Math.round(o.value_gbp_year / (o.effort + o.risk));
}

/** One question per line: "question | guidance" (guidance optional). */
export function parseQuestionLines(text: string) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [body, ...rest] = l.split('|');
      return {
        body: body!.trim().slice(0, 300),
        guidance: rest.join('|').trim().slice(0, 500) || null,
      };
    })
    .filter((q) => q.body);
}
