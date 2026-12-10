import Link from 'next/link';
import { Badge, ButtonLink, Empty, linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatPlainDate, formatTime } from '@/lib/time';

export const metadata = { title: 'Progress reports · IronBridge CRM' };

export default async function ReportsPage() {
  await requireSession('/reports');
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('weekly_report')
      .select('id, week_start, red, amber, green, emailed_at, email_error')
      .order('week_start', { ascending: false })
      .limit(104),
    'reports',
  );
  return (
    <>
      <PageHeader
        title="Progress reports"
        eyebrow="Every Monday at 7am, for each active engagement"
        actions={<ButtonLink href="/reports/this-week">See this week now</ButtonLink>}
      />
      <div className="rounded-panel border border-line bg-surface">
        {rows.length === 0 ? (
          <Empty>
            No reports yet. The first one arrives on Monday at 7am. Until then, see this week&apos;s
            report now.
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <Link className={`${linkClass} font-semibold`} href={`/reports/${r.id}`}>
                  Week of {formatPlainDate(r.week_start)}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  {r.red > 0 && <Badge tone="red">{r.red} red</Badge>}
                  {r.amber > 0 && <Badge tone="amber">{r.amber} amber</Badge>}
                  {r.green > 0 && <Badge tone="green">{r.green} green</Badge>}
                  {r.emailed_at
                    ? `Emailed ${formatDate(r.emailed_at)} ${formatTime(r.emailed_at)}`
                    : r.email_error
                      ? `Not emailed: ${r.email_error}`
                      : 'Not emailed'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
