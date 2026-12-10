/**
 * The Monday progress report: for each live engagement, what finished last week, what is due
 * this week, what is behind plan, the milestones coming up, and a red, amber or green flag.
 *
 * Pure functions over plain data, unit-tested. The same code runs in the CRM (the "This week"
 * preview) and in the weekly-report Edge Function (the stored and emailed report), so the two
 * always agree. Imports carry their .ts extension so Deno can load this file too.
 *
 * Rules (plain English, shown to Mike on the report page):
 * - Dates come from the programme (lib/programme.ts): the planned dates, from the engagement's
 *   start date, task durations and links, skipping weekends and the tenant's non-working days.
 * - Behind plan: a task not at 100% whose planned finish is before the report date.
 * - Red: a task on the critical path is behind plan, the programme finishes after the agreed
 *   end date, or the programme can't be worked out (its links go round in a loop).
 * - Amber: another task is behind plan, or there is no programme yet.
 * - Green: everything else.
 */
import { ProgrammeError, schedule, weightedPercent, WorkingDays, type Link } from './programme.ts';
import { addDays, formatPlainDate, weekStart } from './time.ts';

export type ReportTaskInput = {
  id: string;
  name: string;
  durationDays: number;
  startNoEarlierThan: string | null;
  percent: number;
  completedOn: string | null;
};

export type ReportEngagementInput = {
  id: string;
  ref: string;
  title: string;
  organisationId: string | null;
  organisation: string | null;
  startDate: string | null;
  endDate: string | null;
  tasks: ReportTaskInput[];
  links: Link[];
};

export type Rag = 'red' | 'amber' | 'green';

export type ReportItem = {
  taskId: string;
  name: string;
  /** Finished on (done), planned finish (due, behind) or milestone date. */
  date: string;
  percent: number;
  critical: boolean;
  /** Working days behind plan (behind only). */
  daysLate?: number;
};

export type EngagementReport = {
  id: string;
  ref: string;
  title: string;
  organisationId: string | null;
  organisation: string | null;
  rag: Rag;
  reasons: string[];
  percent: number;
  plannedFinish: string | null;
  endDate: string | null;
  taskCount: number;
  done: ReportItem[];
  due: ReportItem[];
  behind: ReportItem[];
  milestones: ReportItem[];
};

export type WeeklyReport = {
  version: 1;
  /** The report date (London), normally a Monday. */
  today: string;
  weekStart: string;
  weekEnd: string;
  lastWeekStart: string;
  lastWeekEnd: string;
  engagements: EngagementReport[];
  counts: Record<Rag, number>;
};

/** How far ahead the report looks for milestones. */
export const MILESTONE_LOOKAHEAD_DAYS = 28;

const RAG_ORDER: Record<Rag, number> = { red: 0, amber: 1, green: 2 };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const byDate = (a: ReportItem, b: ReportItem) =>
  a.date.localeCompare(b.date) || a.name.localeCompare(b.name);

export function reportEngagement(
  today: string,
  e: ReportEngagementInput,
  nonWorking: string[],
): EngagementReport {
  const weekEnd = addDays(weekStart(today), 6);
  const lastWeekStart = addDays(today, -7);
  const lastWeekEnd = addDays(today, -1);
  const milestoneEnd = addDays(today, MILESTONE_LOOKAHEAD_DAYS - 1);
  const base = {
    id: e.id,
    ref: e.ref,
    title: e.title,
    organisationId: e.organisationId,
    organisation: e.organisation,
    endDate: e.endDate,
    taskCount: e.tasks.length,
    percent: weightedPercent(
      e.tasks.map((t) => ({ durationDays: t.durationDays, percent: t.percent })),
    ),
    done: [] as ReportItem[],
    due: [] as ReportItem[],
    behind: [] as ReportItem[],
    milestones: [] as ReportItem[],
  };

  if (e.tasks.length === 0) {
    return { ...base, rag: 'amber', reasons: ['No programme yet'], plannedFinish: null };
  }

  let sched;
  try {
    sched = schedule(
      e.startDate ?? today,
      e.tasks.map((t) => ({
        id: t.id,
        durationDays: t.durationDays,
        startNoEarlierThan: t.startNoEarlierThan,
      })),
      e.links,
      nonWorking,
    );
  } catch (err) {
    if (!(err instanceof ProgrammeError)) throw err;
    return {
      ...base,
      rag: 'red',
      reasons: [`The programme can't be worked out: ${err.message.toLowerCase()}`],
      plannedFinish: null,
    };
  }

  const cal = new WorkingDays(nonWorking);
  for (const t of e.tasks) {
    const s = sched.tasks.get(t.id)!;
    const item = { taskId: t.id, name: t.name, percent: t.percent, critical: s.critical };
    const complete = t.percent >= 100;
    if (complete) {
      if (t.completedOn && t.completedOn >= lastWeekStart && t.completedOn <= lastWeekEnd) {
        base.done.push({ ...item, date: t.completedOn });
      }
      continue;
    }
    if (s.finish < today) {
      base.behind.push({
        ...item,
        date: s.finish,
        daysLate: Math.max(1, cal.count(s.finish, today)),
      });
    } else if (t.durationDays <= 0) {
      if (s.finish <= milestoneEnd) base.milestones.push({ ...item, date: s.finish });
    } else if (s.finish <= weekEnd) {
      base.due.push({ ...item, date: s.finish });
    }
  }
  base.done.sort(byDate);
  base.due.sort(byDate);
  base.behind.sort(byDate);
  base.milestones.sort(byDate);

  const reasons: string[] = [];
  let rag: Rag = 'green';
  const lateCritical = base.behind.filter((b) => b.critical).length;
  if (base.behind.length) {
    reasons.push(
      `${plural(base.behind.length, 'task')} behind plan` +
        (lateCritical ? `, ${lateCritical} on the critical path` : ''),
    );
    rag = lateCritical ? 'red' : 'amber';
  }
  if (e.endDate && sched.finish && sched.finish > e.endDate) {
    reasons.push(`Finishes after the agreed end date (${formatPlainDate(e.endDate)})`);
    rag = 'red';
  }
  if (!reasons.length) reasons.push('On plan');
  return { ...base, rag, reasons, plannedFinish: sched.finish };
}

export function buildWeeklyReport(
  today: string,
  engagements: ReportEngagementInput[],
  nonWorking: string[],
): WeeklyReport {
  const ws = weekStart(today);
  const rows = engagements
    .map((e) => reportEngagement(today, e, nonWorking))
    .sort((a, b) => RAG_ORDER[a.rag] - RAG_ORDER[b.rag] || a.ref.localeCompare(b.ref));
  const counts: Record<Rag, number> = { red: 0, amber: 0, green: 0 };
  for (const r of rows) counts[r.rag]++;
  return {
    version: 1,
    today,
    weekStart: ws,
    weekEnd: addDays(ws, 6),
    lastWeekStart: addDays(today, -7),
    lastWeekEnd: addDays(today, -1),
    engagements: rows,
    counts,
  };
}

export const RAG_LABEL: Record<Rag, string> = { red: 'Red', amber: 'Amber', green: 'Green' };

/** Database rows (as selected by the CRM and the Edge Function) to report inputs. */
export type EngagementRow = {
  id: string;
  ref: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
  organisation: { id: string; name: string } | null;
};
export type TaskRow = {
  id: string;
  engagement_id: string;
  name: string;
  duration_days: number;
  start_no_earlier_than: string | null;
  percent_complete: number;
  completed_on: string | null;
};
export type LinkRow = {
  engagement_id: string;
  predecessor_id: string;
  successor_id: string;
  lag_days: number;
};

export const ENGAGEMENT_SELECT = 'id, ref, title, start_date, end_date, organisation(id, name)';
export const TASK_SELECT =
  'id, engagement_id, name, duration_days, start_no_earlier_than, percent_complete, completed_on';
export const LINK_SELECT = 'engagement_id, predecessor_id, successor_id, lag_days';

export function reportInputs(
  engagements: EngagementRow[],
  tasks: TaskRow[],
  links: LinkRow[],
): ReportEngagementInput[] {
  return engagements.map((e) => ({
    id: e.id,
    ref: e.ref,
    title: e.title,
    organisationId: e.organisation?.id ?? null,
    organisation: e.organisation?.name ?? null,
    startDate: e.start_date,
    endDate: e.end_date,
    tasks: tasks
      .filter((t) => t.engagement_id === e.id)
      .map((t) => ({
        id: t.id,
        name: t.name,
        durationDays: t.duration_days,
        startNoEarlierThan: t.start_no_earlier_than,
        percent: t.percent_complete,
        completedOn: t.completed_on,
      })),
    links: links
      .filter((l) => l.engagement_id === e.id)
      .map((l) => ({ pred: l.predecessor_id, succ: l.successor_id, lagDays: l.lag_days })),
  }));
}
