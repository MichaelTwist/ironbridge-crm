import Link from 'next/link';
import { Badge, Empty, linkClass } from '@/components/ui';
import { formatPlainDate } from '@/lib/time';
import { RAG_LABEL, type ReportItem, type WeeklyReport } from '@/lib/weekly-report';

const SECTIONS = [
  ['behind', 'Behind plan'],
  ['due', 'Due this week'],
  ['done', 'Finished last week'],
  ['milestones', 'Milestones in the next four weeks'],
] as const;

function detail(kind: (typeof SECTIONS)[number][0], i: ReportItem): string {
  const date = formatPlainDate(i.date);
  if (kind === 'done') return `finished ${date}`;
  if (kind === 'milestones') return date;
  if (kind === 'behind')
    return `planned to finish ${date} · ${i.percent}% done · ${i.daysLate} working day${i.daysLate === 1 ? '' : 's'} late`;
  return `due ${date} · ${i.percent}% done`;
}

/** A progress report (stored or previewed). Every engagement and task links to its record. */
export function WeeklyReportView({ report }: { report: WeeklyReport }) {
  if (report.engagements.length === 0) {
    return (
      <div className="rounded-panel border border-line bg-surface">
        <Empty>No active engagements.</Empty>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {report.counts.red} red · {report.counts.amber} amber · {report.counts.green} green
      </p>
      {report.engagements.map((e) => (
        <section key={e.id} className="rounded-panel border border-line bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">
                <Link className={linkClass} href={`/engagements/${e.id}`}>
                  {e.ref} {e.title}
                </Link>
              </h2>
              {e.organisationId && (
                <p className="text-sm">
                  <Link className={linkClass} href={`/organisations/${e.organisationId}`}>
                    {e.organisation}
                  </Link>
                </p>
              )}
            </div>
            <Badge tone={e.rag}>{RAG_LABEL[e.rag]}</Badge>
          </div>
          <p className="mt-3">
            {e.reasons.join('. ')}. {e.percent}% complete.
            {e.plannedFinish && <> Planned finish {formatPlainDate(e.plannedFinish)}.</>}{' '}
            <Link className={linkClass} href={`/engagements/${e.id}/programme`}>
              Open the programme
            </Link>
          </p>
          {SECTIONS.filter(([key]) => e[key].length).map(([key, heading]) => (
            <div key={key} className="mt-4">
              <h3 className="text-sm font-semibold">{heading}</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {e[key].map((i) => (
                  <li key={i.taskId}>
                    <Link className={linkClass} href={`/engagements/${e.id}/programme/${i.taskId}`}>
                      {i.name}
                    </Link>
                    <span className="text-muted">
                      {' '}
                      · {detail(key, i)}
                      {i.critical && key !== 'done' ? ' · critical' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
      <p className="text-sm text-muted">
        Red: a task on the critical path is behind plan, or the planned finish is after the agreed
        end date. Amber: another task is behind plan, or there is no programme yet. Dates come from
        each engagement&apos;s programme, skipping weekends and bank holidays.
      </p>
    </div>
  );
}
