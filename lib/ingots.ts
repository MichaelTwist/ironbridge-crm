/**
 * Ingots as money: what a client has paid for but not yet had in work is deferred income (a
 * liability), and it becomes income as the Ingots are used or expire. Pure functions over the same
 * ledger and usage that lib/credits.ts uses for the client balance, so the two always agree.
 */
import { creditBalance, type LedgerEntry, type Usage } from './credits';

export type ValuedEntry = LedgerEntry & { amount_gbp: number | null };

const pence = (n: number) => Math.round(n * 100);

/** The pounds behind each credit in a ledger entry: what was paid for it. Free credits are worth 0. */
export function unitValue(e: ValuedEntry, defaultValue: number): number {
  if (e.amount_gbp !== null && e.credits > 0) return e.amount_gbp / e.credits;
  return e.kind === 'purchase' ? defaultValue : 0;
}

/** The day before an ISO date. */
export function dayBefore(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * The position at the end of `asOf`: unused, unexpired credits and the money behind them (deferred
 * income), plus work done beyond what was paid for (overdrawn credits).
 */
export function deferredAt(
  ledger: ValuedEntry[],
  usage: Usage[],
  asOf: string,
  defaultValue: number,
): { credits: number; value: number; overdrawn: number } {
  const known = ledger.filter((e) => e.occurred_on <= asOf);
  const b = creditBalance(
    known,
    usage.filter((u) => u.date <= asOf),
    asOf,
  );
  const byId = new Map(known.map((e) => [e.id, e]));
  let value = 0;
  for (const lot of b.lots) {
    const e = byId.get(lot.id);
    if (e) value += pence(lot.remaining * unitValue(e, defaultValue));
  }
  return { credits: b.available, value: value / 100, overdrawn: b.overdrawn };
}

export type IngotPeriod = {
  openingCredits: number;
  openingValue: number;
  boughtCredits: number;
  /** Money paid for credits in the period: it goes into deferred income. */
  paidIn: number;
  usedCredits: number;
  /** Deferred income released in the period: work delivered plus credits that expired. */
  released: number;
  closingCredits: number;
  closingValue: number;
  overdrawn: number;
};

/** One client's Ingot movement between two dates (both inclusive). */
export function ingotPeriod(
  ledger: ValuedEntry[],
  usage: Usage[],
  from: string,
  to: string,
  defaultValue: number,
): IngotPeriod {
  const opening = deferredAt(ledger, usage, dayBefore(from), defaultValue);
  const closing = deferredAt(ledger, usage, to, defaultValue);
  const inPeriod = (d: string) => d >= from && d <= to;
  const bought = ledger.filter((e) => e.credits > 0 && inPeriod(e.occurred_on));
  const paidIn = bought.reduce((s, e) => s + pence(e.credits * unitValue(e, defaultValue)), 0);
  const usedCredits = usage.filter((u) => inPeriod(u.date)).reduce((s, u) => s + u.credits, 0);
  return {
    openingCredits: opening.credits,
    openingValue: opening.value,
    boughtCredits: Math.round(bought.reduce((s, e) => s + e.credits, 0) * 10) / 10,
    paidIn: paidIn / 100,
    usedCredits: Math.round(usedCredits * 10) / 10,
    released: (pence(opening.value) + paidIn - pence(closing.value)) / 100,
    closingCredits: closing.credits,
    closingValue: closing.value,
    overdrawn: closing.overdrawn,
  };
}

/** Adds up several clients' periods. */
export function sumPeriods(periods: IngotPeriod[]): IngotPeriod {
  const keys: (keyof IngotPeriod)[] = [
    'openingCredits',
    'openingValue',
    'boughtCredits',
    'paidIn',
    'usedCredits',
    'released',
    'closingCredits',
    'closingValue',
    'overdrawn',
  ];
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as IngotPeriod;
  for (const p of periods) for (const k of keys) out[k] = Math.round((out[k] + p[k]) * 100) / 100;
  return out;
}

/** Calendar months from one YYYY-MM to another, inclusive (at most 36). */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  while ((y < ty || (y === ty && m <= tm)) && out.length < 36) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** First and last day of a YYYY-MM month. */
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, '0')}`];
}
