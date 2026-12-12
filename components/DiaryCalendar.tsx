import Link from 'next/link';
import { headers } from 'next/headers';
import type { DiaryRow } from '@/components/DiaryList';
import { layoutDay, type DiaryView } from '@/lib/diary-view';
import { formatTime, londonDate, utcToLondonInput } from '@/lib/time';
import { ScrollToHour } from './ScrollToHour';

const HOUR_PX = 48; // matches h-12 and h-[1152px] (24 hours) below
const MIN_ENTRY_MIN = 25;

const KIND_STYLE: Record<string, string> = {
  meeting: 'border-network bg-network-soft text-network',
  call: 'border-ok bg-ok-soft text-ok',
  task: 'border-violet bg-violet-soft text-violet',
  deadline: 'border-iron bg-iron-soft text-iron',
};

const minutesOfDay = (iso: string) => {
  const t = utcToLondonInput(iso).slice(11, 16);
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
};

const dayHeading = (day: string, style: 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: style,
    day: 'numeric',
    ...(style === 'long' ? { month: 'short' } : {}),
  }).format(new Date(`${day}T12:00:00Z`));

// The strict Content Security Policy blocks style="" attributes, so per-entry positions go in one
// <style> element carrying the request's nonce, and each entry gets a class name.
const GRID_COLS: Record<number, string> = {
  1: 'grid-cols-[3.5rem_minmax(10rem,1fr)]',
  3: 'grid-cols-[3.5rem_repeat(3,minmax(10rem,1fr))]',
  5: 'grid-cols-[3.5rem_repeat(5,minmax(7.5rem,1fr))]',
  7: 'grid-cols-[3.5rem_repeat(7,minmax(7.5rem,1fr))]',
};

const viewHref = (view: DiaryView, date: string) => `/diary?view=${view}&date=${date}`;

function EntryLabel({ r }: { r: DiaryRow }) {
  return (
    <>
      <span className={`font-semibold ${r.done_at ? 'line-through' : ''}`}>{r.title}</span>
      {r.organisation && <span className="opacity-80"> · {r.organisation.name}</span>}
    </>
  );
}

/** Day, 3-day, work week and week: Outlook-style columns with an hour grid. */
export async function TimeGrid({
  days,
  rows,
  today,
  now,
  canWrite,
}: {
  days: string[];
  rows: DiaryRow[];
  today: string;
  now: number;
  canWrite: boolean;
}) {
  const byDay = new Map<string, DiaryRow[]>(days.map((d) => [d, []]));
  for (const r of rows) byDay.get(londonDate(r.starts_at))?.push(r);
  const allDay = (d: string) => byDay.get(d)!.filter((r) => r.all_day);
  const hasAllDay = days.some((d) => allDay(d).length > 0);
  const cols = GRID_COLS[days.length] ?? GRID_COLS[7]!;
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const css: string[] = [];
  const place = (rules: string) => {
    const name = `dc${css.length}`;
    css.push(`.${name}{${rules}}`);
    return name;
  };

  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <div className="min-w-fit">
        {/* Day headings, and the all-day row */}
        <div className={`grid border-b border-line ${cols}`}>
          <div />
          {days.map((d) => (
            <Link
              key={d}
              href={viewHref('day', d)}
              className={`border-l border-line px-2 py-2 text-sm font-semibold hover:bg-paper ${
                d === today ? 'text-network' : 'text-charcoal'
              }`}
            >
              {dayHeading(d)}
            </Link>
          ))}
          {hasAllDay && (
            <>
              <div className="px-1 py-1 text-right text-[11px] text-muted">All day</div>
              {days.map((d) => (
                <div key={d} className="space-y-1 border-l border-line p-1">
                  {allDay(d).map((r) => (
                    <Link
                      key={r.id}
                      href={`/diary/${r.id}`}
                      className={`block truncate rounded border-l-4 px-1.5 py-0.5 text-xs ${KIND_STYLE[r.kind] ?? ''}`}
                    >
                      <EntryLabel r={r} />
                    </Link>
                  ))}
                </div>
              ))}
            </>
          )}
        </div>

        {/* The hour grid */}
        <ScrollToHour hour={7} hourPx={HOUR_PX} className="relative max-h-[38rem] overflow-y-auto">
          <div className={`grid h-[1152px] ${cols}`}>
            <div className="relative">
              {Array.from({ length: 24 }, (_, h) => (
                <span
                  key={h}
                  className={`absolute right-1.5 -translate-y-1/2 text-[11px] text-muted tabular-nums ${place(`top:${h * HOUR_PX}px`)}`}
                >
                  {h === 0 ? '' : `${String(h).padStart(2, '0')}:00`}
                </span>
              ))}
            </div>
            {days.map((d) => {
              const timed = byDay.get(d)!.filter((r) => !r.all_day);
              const placed = layoutDay(
                timed.map((r) => {
                  const start = minutesOfDay(r.starts_at);
                  const end =
                    r.ends_at && londonDate(r.ends_at) === d ? minutesOfDay(r.ends_at) : start + 30;
                  return { id: r.id, start, end: Math.max(end, start + MIN_ENTRY_MIN) };
                }),
              );
              const rowById = new Map(timed.map((r) => [r.id, r]));
              return (
                <div
                  key={d}
                  className={`relative border-l border-line ${d === today ? 'bg-network-soft/30' : ''}`}
                >
                  {Array.from({ length: 24 }, (_, h) =>
                    canWrite ? (
                      <Link
                        key={h}
                        href={`/diary/new?date=${d}&time=${String(h).padStart(2, '0')}:00`}
                        aria-label={`Add at ${String(h).padStart(2, '0')}:00 on ${dayHeading(d, 'long')}`}
                        className="block h-12 border-t border-line/70 hover:bg-paper"
                      />
                    ) : (
                      <div key={h} className="h-12 border-t border-line/70" />
                    ),
                  )}
                  {placed.map((p) => {
                    const r = rowById.get(p.id)!;
                    return (
                      <Link
                        key={p.id}
                        href={`/diary/${r.id}`}
                        className={`absolute overflow-hidden rounded border-l-4 px-1.5 py-0.5 text-xs leading-snug shadow-sm hover:z-10 hover:shadow ${KIND_STYLE[r.kind] ?? ''} ${place(
                          `top:${(p.start / 60) * HOUR_PX + 1}px;height:${((p.end - p.start) / 60) * HOUR_PX - 2}px;left:calc(${((p.column / p.columns) * 100).toFixed(3)}% + 2px);width:calc(${(100 / p.columns).toFixed(3)}% - 4px)`,
                        )}`}
                      >
                        <span className="tabular-nums">{formatTime(r.starts_at)}</span>{' '}
                        <EntryLabel r={r} />
                      </Link>
                    );
                  })}
                  {d === today && (
                    <div
                      aria-hidden
                      className={`pointer-events-none absolute inset-x-0 border-t-2 border-iron ${place(`top:${(now / 60) * HOUR_PX}px`)}`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </ScrollToHour>
      </div>
      <style nonce={nonce}>{css.join('')}</style>
    </div>
  );
}

/** Month: whole weeks, a few entries per day and a link to the rest. */
export function MonthGrid({
  days,
  month,
  rows,
  today,
}: {
  days: string[];
  month: string;
  rows: DiaryRow[];
  today: string;
}) {
  const byDay = new Map<string, DiaryRow[]>(days.map((d) => [d, []]));
  for (const r of rows) byDay.get(londonDate(r.starts_at))?.push(r);
  const SHOW = 3;
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <div className="grid min-w-[42rem] grid-cols-7">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div
            key={d}
            className="border-b border-line px-2 py-1.5 text-xs font-semibold text-muted"
          >
            {d}
          </div>
        ))}
        {days.map((d, i) => {
          const items = byDay.get(d)!;
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          return (
            <div
              key={d}
              className={`min-h-28 border-line p-1 ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${
                inMonth ? '' : 'bg-paper/70'
              }`}
            >
              <Link
                href={viewHref('day', d)}
                className={`mb-1 inline-flex size-7 items-center justify-center rounded-full text-sm ${
                  d === today
                    ? 'bg-network font-semibold text-on-accent'
                    : inMonth
                      ? 'text-charcoal hover:bg-paper'
                      : 'text-muted hover:bg-paper'
                }`}
              >
                {Number(d.slice(8))}
              </Link>
              <ul className="space-y-0.5">
                {items.slice(0, SHOW).map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/diary/${r.id}`}
                      className={`block truncate rounded border-l-4 px-1 text-xs ${KIND_STYLE[r.kind] ?? ''}`}
                    >
                      {!r.all_day && (
                        <span className="tabular-nums">{formatTime(r.starts_at)} </span>
                      )}
                      <span className={r.done_at ? 'line-through' : ''}>{r.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {items.length > SHOW && (
                <Link
                  href={viewHref('day', d)}
                  className="mt-0.5 block text-xs text-network hover:underline"
                >
                  {items.length - SHOW} more
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
