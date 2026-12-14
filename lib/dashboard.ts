/** Numbers for the module dashboards: rates, status colours and monthly totals. Pure, unit-tested. */
import { addDays } from './time';

export type Rag = 'red' | 'amber' | 'green';

/** A share as a whole percentage, or null when there is nothing to divide by. */
export function percent(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

/** Green at or above `green`, amber at or above `amber`, red below. Null stays null. */
export function rateRag(value: number | null, green: number, amber: number): Rag | undefined {
  if (value === null) return undefined;
  if (value >= green) return 'green';
  if (value >= amber) return 'amber';
  return 'red';
}

/**
 * Whether an engagement is keeping pace: how far through its dates we are against how much of
 * its programme is done. Ten points behind is amber, twenty-five is red. No dates, no colour.
 */
export function paceRag(input: {
  start: string | null;
  end: string | null;
  done: number | null;
  today: string;
}): { rag: Rag; elapsed: number } | null {
  const { start, end, done, today } = input;
  if (!start || !end || done === null || end <= start) return null;
  const span = days(start, end);
  const elapsed = Math.max(0, Math.min(100, Math.round((days(start, today) / span) * 100)));
  const behind = elapsed - done;
  const rag: Rag = behind >= 25 ? 'red' : behind >= 10 ? 'amber' : 'green';
  return { rag, elapsed };
}

/** Days from a to b (ISO dates). */
export function days(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** The last `n` months up to and including today's, oldest first, as YYYY-MM. */
export function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split('-').map(Number) as [number, number];
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthLabel = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

/** Totals per month for the months given; dates outside them are ignored. Counts in pence. */
export function byMonth<T>(
  items: T[],
  date: (t: T) => string | null,
  value: (t: T) => number,
  months: string[],
): { month: string; value: number }[] {
  const sums = new Map(months.map((m) => [m, 0]));
  for (const t of items) {
    const d = date(t);
    if (!d) continue;
    const k = d.slice(0, 7);
    if (sums.has(k)) sums.set(k, sums.get(k)! + Math.round(value(t) * 100));
  }
  return months.map((m) => ({ month: m, value: sums.get(m)! / 100 }));
}

/** Within the last `n` days, today included. */
export const withinDays = (date: string | null, today: string, n: number) =>
  date !== null && date > addDays(today, -n) && date <= today;
