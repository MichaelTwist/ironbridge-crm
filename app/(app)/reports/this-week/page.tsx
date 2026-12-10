import Link from 'next/link';
import { linkClass, PageHeader } from '@/components/ui';
import { WeeklyReportView } from '@/components/WeeklyReportView';
import { requireSession } from '@/lib/auth/session';
import { previewWeeklyReport } from '@/lib/data/weekly-report';
import { formatPlainDate } from '@/lib/time';

export const metadata = { title: 'This week · IronBridge CRM' };
export const dynamic = 'force-dynamic';

export default async function ThisWeekPage() {
  await requireSession('/reports/this-week');
  const report = await previewWeeklyReport();
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/reports">
          Progress reports
        </Link>
      </nav>
      <PageHeader
        title="This week, as it stands"
        eyebrow={`Worked out now (${formatPlainDate(report.today)}), the same way as Monday's email`}
      />
      <WeeklyReportView report={report} />
    </>
  );
}
