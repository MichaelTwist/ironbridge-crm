/**
 * Diary views (like Outlook's): which days a view shows, how to move back and forward, and where
 * each entry sits in a day's time grid. Pure functions over plain London dates, unit-tested.
 */
import { addDays, formatPlainDate, weekStart } from './time';

export const DIARY_VIEWS = ['day', '3day', 'workweek', 'week', 'month', 'list'] as const;
export type DiaryView = (typeof DIARY_VIEWS)[number];

export const VIEW_LABELS: Record<DiaryView, string> = {
  day: 'Day',
  '3day': '3 days',
  workweek: 'Work week',
  week: 'Week',
  month: 'Month',
  list: 'List',
};

export const isDiaryView = (v: unknown): v is DiaryView =>
  typeof v === 'string' && (DIARY_VIEWS as readonly string[]).includes(v);

/** The first day of the month containing a plain date. */
export function monthStart(date: string): string {
  return `${date.slice(0, 8)}01`;
}

/** A plain date plus some months, kept on the 1st. */
export function addMonths(date: string, months: number): string {
  const [y, m] = date.split('-').map(Number);
  const at = new Date(Date.UTC(y!, m! - 1 + months, 1));
  return at.toISOString().slice(0, 10);
}

export type DiaryRange = {
  /** Every day shown, in order (for month: whole weeks covering the month). */
  days: string[];
  /** The first and the day after the last day to fetch entries for. */
  from: string;
  to: string;
  /** Dates to go to for the previous and next period. */
  prev: string;
  next: string;
  /** Heading, e.g. "7 – 11 Dec 2026" or "December 2026". */
  title: string;
};

const LIST_DAYS = 30;

export function diaryRange(view: DiaryView, date: string): DiaryRange {
  const span = (start: string, count: number, step: number): DiaryRange => {
    const days = Array.from({ length: count }, (_, i) => addDays(start, i));
    return {
      days,
      from: start,
      to: addDays(start, count),
      prev: addDays(start, -step),
      next: addDays(start, step),
      title: rangeTitle(days[0]!, days[days.length - 1]!),
    };
  };
  switch (view) {
    case 'day':
      return span(date, 1, 1);
    case '3day':
      return span(date, 3, 3);
    case 'workweek':
      return span(weekStart(date), 5, 7);
    case 'week':
      return span(weekStart(date), 7, 7);
    case 'list':
      return span(date, LIST_DAYS, LIST_DAYS);
    case 'month': {
      const first = monthStart(date);
      const gridStart = weekStart(first);
      const nextMonth = addMonths(first, 1);
      const weeks = Math.ceil(
        (Date.parse(nextMonth) - Date.parse(gridStart)) / (7 * 24 * 3600 * 1000),
      );
      const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));
      return {
        days,
        from: gridStart,
        to: addDays(gridStart, weeks * 7),
        prev: addMonths(first, -1),
        next: nextMonth,
        title: new Intl.DateTimeFormat('en-GB', {
          timeZone: 'UTC',
          month: 'long',
          year: 'numeric',
        }).format(new Date(`${first}T00:00:00Z`)),
      };
    }
  }
}

/** "10 Dec 2026", "7 – 11 Dec 2026", "29 Dec 2026 – 2 Jan 2027". */
export function rangeTitle(first: string, last: string): string {
  if (first === last) return formatPlainDate(first);
  const [a, b] = [formatPlainDate(first), formatPlainDate(last)];
  if (first.slice(0, 4) !== last.slice(0, 4)) return `${a} – ${b}`;
  if (first.slice(0, 7) !== last.slice(0, 7)) return `${a.replace(/ \d{4}$/, '')} – ${b}`;
  return `${Number(first.slice(8))} – ${b}`;
}

export type TimedEntry = { id: string; start: number; end: number };
export type PlacedEntry = TimedEntry & { column: number; columns: number };

/**
 * Lays out one day's timed entries (minutes from midnight) side by side where they overlap, as
 * Outlook does: each cluster of overlapping entries shares the width equally.
 */
export function layoutDay(entries: TimedEntry[]): PlacedEntry[] {
  const sorted = [...entries].sort((a, b) => a.start - b.start || b.end - a.end);
  const placed: PlacedEntry[] = [];
  let cluster: PlacedEntry[] = [];
  let clusterEnd = -1;
  const columnEnds: number[] = [];
  const close = () => {
    const columns = Math.max(1, ...cluster.map((e) => e.column + 1));
    for (const e of cluster) e.columns = columns;
    placed.push(...cluster);
    cluster = [];
    columnEnds.length = 0;
  };
  for (const e of sorted) {
    if (cluster.length && e.start >= clusterEnd) close();
    let column = columnEnds.findIndex((end) => end <= e.start);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = e.end;
    cluster.push({ ...e, column, columns: 1 });
    clusterEnd = Math.max(clusterEnd, e.end);
  }
  if (cluster.length) close();
  return placed;
}
