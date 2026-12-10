/**
 * Engagement programmes: working-day calendar and critical path (adapted from Vystra's CPM
 * engine, simplified to whole working days). Pure functions over plain dates, unit-tested.
 *
 * Conventions:
 * 1. Durations and lags are whole working days. Working days are Monday to Friday, less the
 *    tenant's non-working days (bank holidays and closures).
 * 2. A task of N days starting on day S occupies S and the next N-1 working days; it finishes at
 *    the end of its last day. A milestone (0 days) sits on a single day, at the end of the work
 *    that drives it, or on its constraint or the programme start.
 * 3. Forward pass. Links are finish-to-start: successor starts on or after the working day after
 *    the predecessor finishes, plus the lag. A start-no-earlier-than date moves a task later.
 *    Nothing starts before the programme start.
 * 4. Backward pass from the programme finish (the latest early finish). Total float is the number
 *    of working days between early and late start. Critical means float = 0.
 */

export type Task = {
  id: string;
  durationDays: number; // 0 = milestone
  startNoEarlierThan?: string | null; // YYYY-MM-DD
};
export type Link = { pred: string; succ: string; lagDays?: number };

export type Scheduled = {
  id: string;
  start: string; // first working day (YYYY-MM-DD)
  finish: string; // last working day (same as start for a milestone)
  lateStart: string;
  lateFinish: string;
  floatDays: number;
  critical: boolean;
};

export type Schedule = {
  tasks: Map<string, Scheduled>;
  finish: string | null;
};

export class ProgrammeError extends Error {
  constructor(
    message: string,
    readonly ids: string[] = [],
  ) {
    super(message);
  }
}

const DAY = 86_400_000;
const toNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;
const toDate = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/** Working-day arithmetic over Mon–Fri less the given non-working days. */
export class WorkingDays {
  private readonly off: Set<number>;
  constructor(nonWorking: Iterable<string> = []) {
    this.off = new Set([...nonWorking].map(toNum));
  }
  isWorking(n: number): boolean {
    const dow = (n + 4) % 7; // 1970-01-01 was a Thursday: 0 = Sunday
    return dow !== 0 && dow !== 6 && !this.off.has(n);
  }
  /** The first working day on or after n. */
  onOrAfter(n: number): number {
    for (let i = 0; i < 3660; i++) if (this.isWorking(n + i)) return n + i;
    throw new ProgrammeError('No working days in the next ten years');
  }
  /** The last working day on or before n. */
  onOrBefore(n: number): number {
    for (let i = 0; i < 3660; i++) if (this.isWorking(n - i)) return n - i;
    throw new ProgrammeError('No working days in the previous ten years');
  }
  /** Moves k working days from working day n (k may be negative). */
  add(n: number, k: number): number {
    let d = n;
    const step = k >= 0 ? 1 : -1;
    for (let left = Math.abs(k); left > 0;) {
      d += step;
      if (this.isWorking(d)) left--;
    }
    return d;
  }
  /** Working days from a to b (b after a gives a positive count), both working days. */
  between(a: number, b: number): number {
    let count = 0;
    const step = b >= a ? 1 : -1;
    for (let d = a; d !== b; d += step) if (this.isWorking(d + step)) count += step;
    return count;
  }
  /** Public date helpers. */
  next(date: string): string {
    return toDate(this.onOrAfter(toNum(date)));
  }
  addDays(date: string, k: number): string {
    return toDate(this.add(this.onOrAfter(toNum(date)), k));
  }
  count(from: string, to: string): number {
    return this.between(this.onOrAfter(toNum(from)), this.onOrAfter(toNum(to)));
  }
}

/** Ids in dependency order; throws ProgrammeError naming the loop if links go round in a circle. */
export function topoOrder(ids: string[], links: Link[]): string[] {
  const succs = new Map(ids.map((id) => [id, [] as string[]]));
  const indeg = new Map(ids.map((id) => [id, 0]));
  for (const l of links) {
    if (!succs.has(l.pred) || !succs.has(l.succ)) continue;
    succs.get(l.pred)!.push(l.succ);
    indeg.set(l.succ, indeg.get(l.succ)! + 1);
  }
  const queue = ids.filter((id) => indeg.get(id) === 0);
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const s of succs.get(id)!) {
      indeg.set(s, indeg.get(s)! - 1);
      if (indeg.get(s) === 0) queue.push(s);
    }
  }
  if (order.length !== ids.length) {
    const stuck = ids.filter((id) => !order.includes(id));
    throw new ProgrammeError('These tasks depend on each other in a loop', stuck);
  }
  return order;
}

export function schedule(
  start: string,
  tasks: Task[],
  links: Link[],
  nonWorking: Iterable<string> = [],
): Schedule {
  const cal = new WorkingDays(nonWorking);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const valid = links.filter((l) => byId.has(l.pred) && byId.has(l.succ) && l.pred !== l.succ);
  const order = topoOrder(
    tasks.map((t) => t.id),
    valid,
  );
  const preds = new Map(tasks.map((t) => [t.id, [] as Link[]]));
  const succs = new Map(tasks.map((t) => [t.id, [] as Link[]]));
  for (const l of valid) {
    preds.get(l.succ)!.push(l);
    succs.get(l.pred)!.push(l);
  }
  const projectStart = cal.onOrAfter(toNum(start));
  const last = (startDay: number, dur: number) =>
    dur <= 0 ? startDay : cal.add(startDay, dur - 1);

  // Forward pass.
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of order) {
    const t = byId.get(id)!;
    let s = projectStart;
    if (t.startNoEarlierThan) s = Math.max(s, cal.onOrAfter(toNum(t.startNoEarlierThan)));
    for (const l of preds.get(id)!) {
      const pf = ef.get(l.pred)!;
      const pDur = byId.get(l.pred)!.durationDays;
      // After a milestone, work can start the same day; after a task, the next working day.
      const after = pDur <= 0 ? pf : cal.add(pf, 1);
      s = Math.max(s, cal.add(after, l.lagDays ?? 0));
    }
    if (t.durationDays <= 0 && preds.get(id)!.length > 0) {
      // A milestone sits at the end of the work that drives it.
      const driving = Math.max(
        ...preds.get(id)!.map((l) => cal.add(ef.get(l.pred)!, l.lagDays ?? 0)),
      );
      s = Math.max(
        driving,
        t.startNoEarlierThan ? cal.onOrAfter(toNum(t.startNoEarlierThan)) : driving,
      );
    }
    es.set(id, s);
    ef.set(id, last(s, t.durationDays));
  }
  const finish = tasks.length ? Math.max(...[...ef.values()]) : null;

  // Backward pass.
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const t = byId.get(id)!;
    let f = finish!;
    for (const l of succs.get(id)!) {
      const sDur = byId.get(l.succ)!.durationDays;
      const sStart = ls.get(l.succ)!;
      const latest =
        sDur <= 0
          ? cal.add(sStart, -(l.lagDays ?? 0))
          : t.durationDays <= 0
            ? cal.add(sStart, -(l.lagDays ?? 0))
            : cal.add(sStart, -1 - (l.lagDays ?? 0));
      f = Math.min(f, latest);
    }
    lf.set(id, f);
    ls.set(id, t.durationDays <= 0 ? f : cal.add(f, -(t.durationDays - 1)));
  }

  const result = new Map<string, Scheduled>();
  for (const t of tasks) {
    const floatDays = Math.max(0, cal.between(es.get(t.id)!, ls.get(t.id)!));
    result.set(t.id, {
      id: t.id,
      start: toDate(es.get(t.id)!),
      finish: toDate(ef.get(t.id)!),
      lateStart: toDate(ls.get(t.id)!),
      lateFinish: toDate(lf.get(t.id)!),
      floatDays,
      critical: floatDays === 0,
    });
  }
  return { tasks: result, finish: finish === null ? null : toDate(finish) };
}

/** England and Wales bank holidays (gov.uk), used to prefill each tenant's non-working days. */
export const ENGLAND_WALES_BANK_HOLIDAYS: [string, string][] = [
  ['2026-01-01', "New Year's Day"],
  ['2026-04-03', 'Good Friday'],
  ['2026-04-06', 'Easter Monday'],
  ['2026-05-04', 'Early May bank holiday'],
  ['2026-05-25', 'Spring bank holiday'],
  ['2026-08-31', 'Summer bank holiday'],
  ['2026-12-25', 'Christmas Day'],
  ['2026-12-28', 'Boxing Day (substitute day)'],
  ['2027-01-01', "New Year's Day"],
  ['2027-03-26', 'Good Friday'],
  ['2027-03-29', 'Easter Monday'],
  ['2027-05-03', 'Early May bank holiday'],
  ['2027-05-31', 'Spring bank holiday'],
  ['2027-08-30', 'Summer bank holiday'],
  ['2027-12-27', 'Christmas Day (substitute day)'],
  ['2027-12-28', 'Boxing Day (substitute day)'],
];

/** Overall progress: each task's % complete weighted by its duration (milestones count as 1). */
export function weightedPercent(tasks: { durationDays: number; percent: number }[]): number {
  const weight = (d: number) => Math.max(1, d);
  const total = tasks.reduce((s, t) => s + weight(t.durationDays), 0);
  if (!total) return 0;
  const done = tasks.reduce((s, t) => s + (weight(t.durationDays) * t.percent) / 100, 0);
  return Math.round((done / total) * 100);
}
