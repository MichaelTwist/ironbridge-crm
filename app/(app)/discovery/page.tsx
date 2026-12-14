import Link from 'next/link';
import { Empty, linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadAllDiscoverySessions } from '@/lib/data/discovery';
import { CATEGORIES, CATEGORY_LABELS, suggestedStart } from '@/lib/discovery';
import { loadFramework } from '@/lib/data/framework';
import { formatPlainDate } from '@/lib/time';

export const metadata = { title: 'Discovery · IronBridge CRM' };

const show = (n: number | null) => (n === null ? '–' : String(n));

/** Every client's discovery sessions and Bridge Scores in one list. */
export default async function DiscoveryListPage() {
  await requireSession('/discovery');
  const [sessions, f] = await Promise.all([loadAllDiscoverySessions(), loadFramework()]);
  // The latest session per client decides where that client should start.
  const seen = new Set<string>();

  return (
    <>
      <PageHeader title="Discovery" eyebrow="Bridge Scores across all clients" />
      <p className="mb-6 max-w-3xl text-sm text-muted">
        Start a new session from the client&apos;s Discovery tab. The suggested starting stage is
        shown against each client&apos;s latest session.
      </p>
      <div className="overflow-x-auto rounded-panel border border-line bg-surface">
        {sessions.length === 0 ? (
          <Empty>No discovery sessions yet.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Held</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3 text-right">Overall</th>
                {CATEGORIES.map((c) => (
                  <th key={c} className="px-4 py-3 text-right">
                    {CATEGORY_LABELS[c]}
                  </th>
                ))}
                <th className="px-4 py-3">Suggested start</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const orgId = s.organisation?.id ?? '';
                const latest = orgId && !seen.has(orgId);
                if (orgId) seen.add(orgId);
                const start = latest ? suggestedStart(s.score) : null;
                const stage = start ? f.stages.find((x) => x.position === start.position) : null;
                return (
                  <tr key={s.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link
                        className={linkClass}
                        href={`/organisations/${orgId}/discovery/${s.id}`}
                      >
                        {formatPlainDate(s.held_on)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {s.organisation ? (
                        <Link className={linkClass} href={`/organisations/${orgId}/discovery`}>
                          {s.organisation.name}
                        </Link>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{show(s.score.overall)}</td>
                    {CATEGORIES.map((c) => (
                      <td key={c} className="px-4 py-3 text-right">
                        {show(s.score[c])}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-muted">{stage?.name ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
