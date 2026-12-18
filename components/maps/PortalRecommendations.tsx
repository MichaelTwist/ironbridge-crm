import { RecBands, RecCard } from './Recommendations';
import { formatPenceWhole, longDate } from './kit';
import { readSnapshot } from '@/lib/recommendations';
import { londonDate } from '@/lib/time';

export type PortalRecs = {
  published_at: string;
  content: unknown;
  summary: string | null;
  summary_by_rivet: boolean;
} | null;

/** "What to build next" in the client portal: the latest published list, read-only (REQ-138). */
export function PortalRecommendations({ data }: { data: PortalRecs }) {
  const c = readSnapshot(data?.content);
  if (!data || !c)
    return (
      <section className="mt-8" aria-labelledby="what-to-build">
        <h2 id="what-to-build" className="font-display text-xl font-semibold">
          What to build next
        </h2>
        <p className="text-sm text-muted">
          Nothing has been published yet. Your IronBridge consultant will share recommendations here
          once your processes are mapped.
        </p>
      </section>
    );
  return (
    <section className="mt-8" aria-labelledby="what-to-build">
      <h2 id="what-to-build" className="font-display text-xl font-semibold">
        What to build next
      </h2>
      <p className="mb-3 text-sm text-muted">
        Published {longDate(londonDate(data.published_at))}. Together these could save about{' '}
        {formatPenceWhole(c.totals.savingPerYearPence)} per year. “Estimated” figures come from
        estimated times, “Measured” from times we measured.
      </p>
      {data.summary ? (
        <div className="mb-4 rounded border border-line bg-surface p-3 text-sm">
          <p>{data.summary}</p>
          {data.summary_by_rivet ? (
            <p className="mt-1 text-xs text-muted">Drafted by Rivet and checked by IronBridge.</p>
          ) : null}
        </div>
      ) : null}
      <RecBands recs={c.recommendations} card={(r) => <RecCard r={r} />} />
    </section>
  );
}
