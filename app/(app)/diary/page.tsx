import Link from 'next/link';
import { cookies } from 'next/headers';
import { MonthGrid, TimeGrid } from '@/components/DiaryCalendar';
import { DIARY_SELECT, DiaryList, type DiaryRow } from '@/components/DiaryList';
import { RememberDiaryView } from '@/components/RememberDiaryView';
import { ButtonLink, PageHeader, Panel, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import {
  DIARY_VIEWS,
  diaryRange,
  isDiaryView,
  VIEW_LABELS,
  type DiaryView,
} from '@/lib/diary-view';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate, londonToUtc, utcToLondonInput } from '@/lib/time';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Diary · IronBridge CRM' };

const validDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && londonToUtc(v) !== null;

export default async function DiaryPage({ searchParams }: Props) {
  const session = await requireSession('/diary');
  const p = await searchParams;
  const nowIso = new Date().toISOString();
  const today = londonDate(nowIso);
  const remembered = (await cookies()).get('diary_view')?.value;
  const view: DiaryView = isDiaryView(p.view)
    ? p.view
    : isDiaryView(remembered)
      ? remembered
      : 'week';
  // Older links used ?week=YYYY-MM-DD.
  const date = validDate(p.date) ? p.date : validDate(p.week) ? p.week : today;
  const range = diaryRange(view, date);

  const supabase = await supabaseServer();
  const [periodRows, openTasks] = await Promise.all([
    supabase
      .from('diary_entry')
      .select(DIARY_SELECT)
      .gte('starts_at', londonToUtc(range.from)!)
      .lt('starts_at', londonToUtc(range.to)!)
      .order('starts_at')
      .limit(1000),
    supabase
      .from('diary_entry')
      .select(DIARY_SELECT)
      .in('kind', ['task', 'deadline'])
      .is('done_at', null)
      .lt('starts_at', londonToUtc(today)!)
      .order('starts_at')
      .limit(100),
  ]);
  const rows = must(periodRows, 'diary') as unknown as DiaryRow[];
  const overdue = must(openTasks, 'tasks') as unknown as DiaryRow[];
  const nowLocal = utcToLondonInput(nowIso);
  const nowMinutes = Number(nowLocal.slice(11, 13)) * 60 + Number(nowLocal.slice(14, 16));
  const href = (v: DiaryView, d: string) => `/diary?view=${v}&date=${d}`;

  return (
    <>
      <RememberDiaryView view={view} />
      <PageHeader
        title="Diary"
        actions={
          session.canWrite && <ButtonLink href={`/diary/new?date=${date}`}>Add to diary</ButtonLink>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link className={quietButton} href={href(view, today)}>
            Today
          </Link>
          <Link className={quietButton} href={href(view, range.prev)} aria-label="Previous">
            ‹
          </Link>
          <Link className={quietButton} href={href(view, range.next)} aria-label="Next">
            ›
          </Link>
          <h2 className="ml-1 font-display text-lg font-semibold">{range.title}</h2>
        </div>
        <nav
          aria-label="Diary view"
          className="flex flex-wrap rounded-full border border-line bg-surface p-0.5"
        >
          {DIARY_VIEWS.map((v) => (
            <Link
              key={v}
              href={href(v, date)}
              aria-current={v === view ? 'page' : undefined}
              className={`min-h-9 rounded-full px-3 py-1.5 text-sm font-medium ${
                v === view ? 'bg-network text-on-accent' : 'text-charcoal hover:bg-paper'
              }`}
            >
              {VIEW_LABELS[v]}
            </Link>
          ))}
        </nav>
      </div>

      {overdue.length > 0 && (
        <div className="mb-6">
          <Panel title="Still open from earlier">
            <DiaryList rows={overdue} canWrite={session.canWrite} />
          </Panel>
        </div>
      )}

      {view === 'month' ? (
        <MonthGrid days={range.days} month={date} rows={rows} today={today} />
      ) : view === 'list' ? (
        <DiaryList rows={rows} canWrite={session.canWrite} empty="Nothing in the next 30 days." />
      ) : (
        <TimeGrid
          days={range.days}
          rows={rows}
          today={today}
          now={nowMinutes}
          canWrite={session.canWrite}
        />
      )}
      <p className="mt-4 text-sm text-muted">
        Times are UK time.
        {session.canWrite && ' Click an empty slot to add something at that time.'}
      </p>
    </>
  );
}
