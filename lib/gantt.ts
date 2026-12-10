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
