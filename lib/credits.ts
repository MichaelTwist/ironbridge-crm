/**
 * Client credits ("Ingots" to begin with; the name is a setting). Pure functions, unit-tested.
 *
 * A client buys credits (purchases) and admins can correct the balance (adjustments). Usage comes
 * from two places, worked out live from the records it depends on:
 *   - fixed engagements: each stage's agreed weight, drawn in full once the stage has started;
 *   - time engagements: billable time, converted at the credits-per-hour rate.
 * Every charge (a time entry or a task) is rounded up to the client's charging unit, so with the
 * default unit of 1 nothing is ever charged in part credits and the least charge is 1.
 * Usage is taken from the oldest unexpired purchase first. Credits left on a purchase after its
 * expiry date are expired, not available.
 */

export type LedgerEntry = {
  id: string;
  kind: 'purchase' | 'adjustment';
  credits: number;
  occurred_on: string;
  expires_on: string | null;
  note?: string | null;
};

export type Usage = {
  date: string;
  credits: number;
  label: string;
  engagementId?: string;
};

export type Lot = {
  id: string;
  date: string;
  expires: string | null;
  credits: number;
  remaining: number;
};

export type Balance = {
  /** Everything bought or added, expired or not. */
  bought: number;
  used: number;
  expired: number;
  available: number;
  /** Usage that no credit covered: work done on account. */
  overdrawn: number;
  /** Available is at or under the low-balance threshold (or overdrawn). */
  low: boolean;
  /** Unexpired lots with credit left, soonest expiry first. */
  lots: Lot[];
  /** Every movement in date order with the running balance (for the chart and statement). */
  history: { date: string; change: number; balance: number; label: string }[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Works out the balance on `today`. */
export function creditBalance(
  ledger: LedgerEntry[],
  usage: Usage[],
  today: string,
  lowPercent = 25,
): Balance {
  const lots: Lot[] = ledger
    .filter((e) => e.credits > 0)
    .map((e) => ({
      id: e.id,
      date: e.occurred_on,
      expires: e.kind === 'purchase' ? e.expires_on : null,
      credits: e.credits,
      remaining: e.credits,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  // Negative adjustments use credit like any other usage.
  const draws = [
    ...usage.filter((u) => u.credits > 0),
    ...ledger
      .filter((e) => e.credits < 0)
      .map((e) => ({ date: e.occurred_on, credits: -e.credits, label: e.note || 'Correction' })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  let overdrawn = 0;
  for (const d of draws) {
    let need = d.credits;
    for (const lot of lots) {
      if (need <= 0) break;
      if (lot.remaining <= 0 || lot.date > d.date) continue;
      if (lot.expires && lot.expires < d.date) continue;
      const take = Math.min(lot.remaining, need);
      lot.remaining -= take;
      need -= take;
    }
    // Usage before any credit was bought, or beyond it, is still owed: take it from later lots
    // as they arrive, otherwise it stays overdrawn.
    if (need > 0) {
      for (const lot of lots) {
        if (need <= 0) break;
        if (lot.remaining <= 0 || (lot.expires && lot.expires < d.date)) continue;
        const take = Math.min(lot.remaining, need);
        lot.remaining -= take;
        need -= take;
      }
    }
    overdrawn += need;
  }

  const live = lots.filter((l) => !l.expires || l.expires >= today);
  const expired = lots
    .filter((l) => l.expires && l.expires < today)
    .reduce((s, l) => s + l.remaining, 0);
  const available = live.reduce((s, l) => s + l.remaining, 0);
  const bought = lots.reduce((s, l) => s + l.credits, 0);
  const used = draws.reduce((s, d) => s + d.credits, 0) - overdrawn;
  const liveTotal = live.reduce((s, l) => s + l.credits, 0);

  // A statement: purchases in, usage out, expiries out, in date order.
  const moves = [
    ...ledger
      .filter((e) => e.credits > 0)
      .map((e) => ({
        date: e.occurred_on,
        change: e.credits,
        label: e.note || (e.kind === 'purchase' ? 'Credits bought' : 'Credits added'),
      })),
    ...draws.map((d) => ({ date: d.date, change: -d.credits, label: d.label })),
    ...lots
      .filter((l) => l.expires && l.expires < today && l.remaining > 0)
      .map((l) => ({ date: l.expires!, change: -l.remaining, label: 'Credits expired' })),
  ].sort((a, b) => a.date.localeCompare(b.date) || b.change - a.change);
  let running = 0;
  const history = moves.map((m) => {
    running += m.change;
    return { ...m, change: round1(m.change), balance: round1(running) };
  });

  return {
    bought: round1(bought),
    used: round1(used),
    expired: round1(expired),
    available: round1(available),
    overdrawn: round1(overdrawn),
    low: overdrawn > 0 || (liveTotal > 0 && available <= (liveTotal * lowPercent) / 100),
    lots: live
      .filter((l) => l.remaining > 0)
      .map((l) => ({ ...l, remaining: round1(l.remaining) }))
      .sort((a, b) => (a.expires ?? '9999').localeCompare(b.expires ?? '9999')),
    history,
  };
}

/** Credits for a number of minutes at the given rate, to one decimal place. */
export const creditsForMinutes = (minutes: number, perHour: number) =>
  round1((minutes / 60) * perHour);

/**
 * A charge rounded up to the charging unit: at least one unit, never part of one. With a unit of
 * 1, 0.3 → 1 and 1.2 → 2; with 0.5, 0.3 → 0.5. Nothing to charge stays 0.
 */
export function roundToUnit(credits: number, unit: number): number {
  if (!(credits > 0)) return 0;
  if (!(unit > 0)) return round1(credits);
  // The small allowance stops 1.0000001 (floating-point noise) becoming 2.
  return round1(Math.ceil(credits / unit - 1e-9) * unit);
}

/** The date a purchase made on `date` expires, `months` later. */
export function expiryDate(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/**
 * Usage from one engagement. Fixed: each task's credit allocation, drawn in full once the task
 * has started, dated when it started. Time: each billable entry at the hourly rate. Each draw is
 * rounded up to the client's charging unit.
 */
export function engagementUsage(input: {
  engagementId: string;
  ref: string;
  mode: 'fixed' | 'time';
  perHour: number;
  /** The client's charging unit (organisation.credit_unit, else the framework default). */
  unit: number;
  tasks: { name: string; credits: number; startedOn: string | null }[];
  time: { work_date: string; minutes: number; billable: boolean }[];
}): Usage[] {
  if (input.mode === 'fixed')
    return input.tasks
      .filter((t) => t.startedOn && t.credits > 0)
      .map((t) => ({
        date: t.startedOn!,
        credits: roundToUnit(t.credits, input.unit),
        label: `${input.ref} ${t.name}`,
        engagementId: input.engagementId,
      }));
  return input.time
    .filter((t) => t.billable && t.minutes > 0)
    .map((t) => ({
      date: t.work_date,
      credits: roundToUnit((t.minutes / 60) * input.perHour, input.unit),
      label: `${input.ref} time`,
      engagementId: input.engagementId,
    }));
}

/**
 * When a task started, for drawing its credits: the first day time was logged on it, else the
 * day it was completed, else today if it shows any progress. Null if it hasn't started.
 */
export function taskStartedOn(
  task: { percent_complete: number; completed_on: string | null },
  firstTime: string | null,
  today: string,
): string | null {
  if (firstTime) return firstTime;
  if (task.completed_on) return task.completed_on;
  return task.percent_complete > 0 ? today : null;
}

/**
 * For IronBridge's own view of a fixed stage: how much of its weight the time logged so far
 * would have cost. Over 100% means the stage is running over.
 */
export function stageBurn(weight: number, minutes: number, perHour: number) {
  const spent = creditsForMinutes(minutes, perHour);
  return {
    spent,
    percent: weight > 0 ? Math.round((spent / weight) * 100) : spent > 0 ? 100 : 0,
    over: spent > weight,
  };
}

/** Hours and minutes for display, e.g. 90 → "1h 30m". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Parses "1.5", "1:30", "90m" or "2h" into minutes (null if not understood). */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase();
  let m: RegExpMatchArray | null;
  let minutes: number | null = null;
  if ((m = s.match(/^(\d{1,2}):([0-5]\d)$/))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = s.match(/^(\d+)\s*m(in(ute)?s?)?$/))) minutes = Number(m[1]);
  else if ((m = s.match(/^(\d+(?:\.\d+)?)\s*h(ours?|rs?)?$/)))
    minutes = Math.round(Number(m[1]) * 60);
  else if ((m = s.match(/^(\d+)\s*h\s*(\d+)\s*m?$/))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if (/^\d+(?:\.\d+)?$/.test(s)) minutes = Math.round(Number(s) * 60);
  if (minutes === null || minutes < 1 || minutes > 1440) return null;
  return minutes;
}

/**
 * What a client sees instead of the internal credit name (Mike, 14 Dec 2026: "Ingots" stay
 * internal). Credits are shown to clients as prepaid hours of consultancy time.
 */
export const CLIENT_CREDIT_LABEL = 'Prepaid consultancy time';

/** A credit amount as client-facing hours, e.g. 12 credits at 1 an hour → "12 hours". */
export function clientHours(credits: number, perHour: number): string {
  const hours = perHour > 0 ? Math.round((credits / perHour) * 10) / 10 : 0;
  return `${hours.toLocaleString('en-GB')} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** The invoice or quote line for a credit pack, worded for the client. */
export function creditPackDescription(credits: number, perHour: number, expiryMonths: number) {
  return `${CLIENT_CREDIT_LABEL}: ${clientHours(credits, perHour)}, valid for ${expiryMonths} months from payment`;
}
