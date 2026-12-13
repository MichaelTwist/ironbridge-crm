/**
 * Gantt chart geometry: where the date scale starts and ends, how wide a day is, and the
 * month and week marks. Pure functions over plain dates, unit-tested.
 */
import { addDays, weekStart } from './time';

const DAY = 86_400_000;
export const dayIndex = (from: string, date: string) =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

export type Scale = {
  from: string; // a Monday
  days: number;
  dayPx: number;
  months: { label: string; x: number }[];
  weeks: { label: string; x: number }[];
};

/** A scale covering first..last with some breathing room, fitting roughly targetPx wide. */
export function ganttScale(first: string, last: string, targetPx = 900): Scale {
  const from = weekStart(addDays(first, -3));
  const to = addDays(weekStart(addDays(last, 7)), 7);
  const days = Math.max(7, dayIndex(from, to));
  const dayPx = Math.min(28, Math.max(4, Math.floor(targetPx / days)));
  const months: Scale['months'] = [];
  const weeks: Scale['weeks'] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (d.endsWith('-01') || i === 0)
      months.push({
        label: new Intl.DateTimeFormat('en-GB', {
          timeZone: 'UTC',
          month: 'short',
          year: 'numeric',
        }).format(new Date(`${d}T00:00:00Z`)),
        x: i * dayPx,
      });
    if (i % 7 === 0) weeks.push({ label: String(Number(d.slice(8))), x: i * dayPx });
  }
  return { from, days, dayPx, months, weeks };
}

const num = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;
const iso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/**
 * What a drag on the Gantt chart means for the task.
 * - move: the bar's new first day becomes the task's start-no-earlier-than date (snapped forward
 *   to a working day). The scheduler still keeps it after the work it follows.
 * - resize: the bar's new last day sets the duration in working days (at least 1).
 */
export function dragResult(
  kind: 'move' | 'resize',
  bar: { start: string; finish: string },
  deltaDays: number,
  nonWorking: string[],
): { start_no_earlier_than: string } | { duration_days: number } {
  const off = new Set(nonWorking.map(num));
  const working = (n: number) => {
    const dow = (n + 4) % 7;
    return dow !== 0 && dow !== 6 && !off.has(n);
  };
  if (kind === 'move') {
    let n = num(bar.start) + deltaDays;
    for (let i = 0; i < 3660 && !working(n); i++) n++;
    return { start_no_earlier_than: iso(n) };
  }
  const start = num(bar.start);
  let end = num(bar.finish) + deltaDays;
  for (let i = 0; i < 3660 && end > start && !working(end); i++) end--;
  let days = 0;
  for (let d = start; d <= end; d++) if (working(d)) days++;
  return { duration_days: Math.max(1, days) };
}

/** Stage summary rows: tasks grouped under their stage (in stage order), unstaged tasks last. */
export function groupByStage<T extends { id: string }>(
  tasks: T[],
  stageOf: (taskId: string) => { id: string; name: string; position: number } | null,
): (
  | { kind: 'stage'; stage: { id: string; name: string; position: number }; tasks: T[] }
  | { kind: 'task'; task: T; staged: boolean }
)[] {
  const stages = new Map<
    string,
    { stage: { id: string; name: string; position: number }; tasks: T[] }
  >();
  const loose: T[] = [];
  for (const t of tasks) {
    const s = stageOf(t.id);
    if (!s) loose.push(t);
    else {
      if (!stages.has(s.id)) stages.set(s.id, { stage: s, tasks: [] });
      stages.get(s.id)!.tasks.push(t);
    }
  }
  return [
    ...[...stages.values()]
      .sort((a, b) => a.stage.position - b.stage.position)
      .flatMap((g) => [
        { kind: 'stage' as const, stage: g.stage, tasks: g.tasks },
        ...g.tasks.map((task) => ({ kind: 'task' as const, task, staged: true })),
      ]),
    ...loose.map((task) => ({ kind: 'task' as const, task, staged: false })),
  ];
}
