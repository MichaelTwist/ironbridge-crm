/**
 * Rivet's short summary of a company's "What to build next" list (REQ-141, REQ-142). Rivet is sent
 * only that company's list (the same figures the client will see) and writes a few plain sentences;
 * a person edits and confirms it before it is published. Every pound figure in the draft must be
 * one of the list's own, or the draft is replaced by one built from the figures alone.
 */
export type RecSummaryInput = {
  company: string;
  recommendations: {
    band: string;
    rank: number;
    buildName: string;
    process: string;
    savingPerYearPence: number;
    paybackMonths: number | null;
    aiImpactAssessmentNeeded: boolean;
  }[];
  totals: { savingPerYearPence: number; quickWins: number; fixFirst: number };
};

/** £1,234 (whole pounds, as the summary rounds them). */
export const pounds = (p: number) =>
  `£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

/** The summary built from the figures alone: used when Rivet isn't set up or strays from them. */
export function templateSummary(input: RecSummaryInput): string {
  const first = (band: string) =>
    input.recommendations.filter((r) => r.band === band).sort((a, b) => a.rank - b.rank)[0];
  const parts: string[] = [
    `We looked at ${input.company}'s mapped processes and found about ${pounds(input.totals.savingPerYearPence)} per year that could be saved.`,
  ];
  const fix = first('fix_first');
  if (fix)
    parts.push(
      `Start by changing the process in "${fix.process}" (worth about ${pounds(fix.savingPerYearPence)} per year) before building anything.`,
    );
  const quick = first('quick_win');
  if (quick)
    parts.push(
      `The best quick win is ${quick.buildName.toLowerCase()} for "${quick.process}", which pays for itself in about ${quick.paybackMonths} months.`,
    );
  const bigger = first('bigger_build');
  if (bigger)
    parts.push(
      `After that, ${bigger.buildName.toLowerCase()} for "${bigger.process}" saves about ${pounds(bigger.savingPerYearPence)} per year.`,
    );
  if (input.recommendations.some((r) => r.aiImpactAssessmentNeeded))
    parts.push('Where AI would handle personal data, we will do an AI impact assessment first.');
  return parts.join(' ');
}

/** True when every £ figure in the text is one of the list's own (to the pound or the penny). */
export function usesOnlyListFigures(text: string, input: RecSummaryInput): boolean {
  const allowed = new Set<string>();
  const add = (p: number) => {
    allowed.add(pounds(p));
    allowed.add(`£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: 2 })}`);
  };
  add(input.totals.savingPerYearPence);
  for (const r of input.recommendations) add(r.savingPerYearPence);
  const found = text.match(/£[\d,]+(?:\.\d{2})?/g) ?? [];
  return found.every((f) => allowed.has(f));
}
