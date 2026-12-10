import Link from 'next/link';
import { DIARY_SELECT, DiaryList, type DiaryRow } from '@/components/DiaryList';
import { ButtonLink, linkClass, PageHeader, Panel, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatPlainDate, londonDate, londonToUtc, weekStart } from '@/lib/time';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Diary · IronBridge CRM' };

export default async function DiaryPage({ searchParams }: Props) {
  const session = await requireSession('/diary');
  const p = await searchParams;
  const today = londonDate(new Date().toISOString());
  const week =
    typeof p.week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.week) && londonToUtc(p.week)
      ? weekStart(p.week)
      : weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));

  const supabase = await supabaseServer();
  const [weekRows, openTasks] = await Promise.all([
    supabase
      .from('diary_entry')
      .select(DIARY_SELECT)
      .gte('starts_at', londonToUtc(week)!)
      .lt('starts_at', londonToUtc(addDays(week, 7))!)
      .order('starts_at')
      .limit(500),
    supabase
      .from('diary_entry')
      .select(DIARY_SELECT)
      .in('kind', ['task', 'deadline'])
      .is('done_at', null)
      .lt('starts_at', londonToUtc(week)!)
      .order('starts_at')
      .limit(100),
  ]);
  const rows = must(weekRows, 'diary') as unknown as DiaryRow[];
  const overdue = must(openTasks, 'tasks') as unknown as DiaryRow[];

  return (
    <>
      <PageHeader
        title="Diary"
        eyebrow={`Week of ${formatPlainDate(week)}`}
        actions={
          <>
            <Link className={quietButton} href={`/diary?week=${addDays(week, -7)}`}>
              Previous week
            </Link>
            {week !== weekStart(today) && (
              <Link className={quietButton} href="/diary">
                This week
              </Link>
            )}
            <Link className={quietButton} href={`/diary?week=${addDays(week, 7)}`}>
              Next week
            </Link>
            {session.canWrite && <ButtonLink href="/diary/new">Add to diary</ButtonLink>}
          </>
        }
      />
      {overdue.length > 0 && (
        <div className="mb-6">
          <Panel title="Still open from earlier">
            <DiaryList rows={overdue} canWrite={session.canWrite} />
          </Panel>
        </div>
      )}
      <DiaryList rows={rows} canWrite={session.canWrite} days={days} />
      <p className="mt-6 text-sm text-muted">
        Times are UK time.{' '}
        <Link className={linkClass} href="/diary">
          Back to this week
        </Link>
      </p>
    </>
  );
}
