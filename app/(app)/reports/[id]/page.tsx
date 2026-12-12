import Link from 'next/link';
import { notFound } from 'next/navigation';
import { linkClass, PageHeader } from '@/components/ui';
import { WeeklyReportView } from '@/components/WeeklyReportView';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatPlainDate, formatTime } from '@/lib/time';
import type { WeeklyReport } from '@/lib/weekly-report';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Progress report · IronBridge CRM' };

export default async function ReportPage({ params }: Props) {
  const { id } = await params;
  await requireSession(`/reports/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await supabaseServer();
  const row = must(
    await supabase
      .from('weekly_report')
      .select('id, week_start, report_date, report, emailed_at, emailed_to')
      .eq('id', id)
      .maybeSingle(),
    'report',
  );
  if (!row) notFound();
  const report = row.report as unknown as WeeklyReport;
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/reports">
          Progress reports
        </Link>
      </nav>
      <PageHeader
        title={`Week of ${formatPlainDate(row.week_start)}`}
        eyebrow={
          row.emailed_at
            ? `As at ${formatPlainDate(row.report_date)}, emailed ${formatDate(row.emailed_at)} ${formatTime(row.emailed_at)}`
            : `As at ${formatPlainDate(row.report_date)}`
        }
      />
      <WeeklyReportView report={report} />
    </>
  );
}
