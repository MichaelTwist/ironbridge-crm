import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { PrintButton } from '@/components/PrintButton';
import { RecBands, RecCard } from '@/components/maps/Recommendations';
import { btn2Cls, formatPenceWhole, longDate } from '@/components/maps/kit';
import { db, needRead } from '@/lib/maps-server';
import { readSnapshot } from '@/lib/recommendations';
import { londonDate } from '@/lib/time';

/** The published list as a PDF pack (REQ-140): what the client sees, logo at 240 px, Montserrat. */
export default async function RecPrint({ params }: { params: Promise<{ id: string }> }) {
  await needRead('delivery');
  const { id } = await params;
  const { data } = await (
    await db()
  )
    .from('rec_snapshot')
    .select('created_at, content, summary, summary_draft_id')
    .eq('organisation_id', id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const c = readSnapshot(data?.content);
  if (!data || !c) notFound();
  return (
    <article className="print-page mx-auto max-w-5xl bg-surface p-6 font-sans">
      <div className="mb-4 flex gap-2 print:hidden">
        <Link href={`/organisations/${id}/build`} className={btn2Cls}>
          ← Back
        </Link>
        <PrintButton />
      </div>
      <header className="mb-4 flex items-start justify-between gap-4">
        <Logo width={240} />
        <div className="text-right text-sm">
          <div className="font-display text-xl font-semibold">What to build next</div>
          <div>{c.company}</div>
          <div className="text-muted">Published {longDate(londonDate(data.created_at))}</div>
        </div>
      </header>
      <p className="mb-3 text-sm">
        Together these could save about{' '}
        <strong>{formatPenceWhole(c.totals.savingPerYearPence)}</strong> per year and{' '}
        <strong>{c.totals.hoursSavedPerMonth.toFixed(2)}</strong> hours a month. Figures marked
        “Estimated” come from estimated times; “Measured” ones from times we measured.
      </p>
      {data.summary ? (
        <section className="mb-4 rounded border border-line p-3 text-sm">
          <h2 className="mb-1 font-display font-semibold">Summary</h2>
          <p>{data.summary}</p>
          {data.summary_draft_id ? (
            <p className="mt-1 text-xs text-muted">Drafted by Rivet and checked by IronBridge.</p>
          ) : null}
        </section>
      ) : null}
      <RecBands recs={c.recommendations} card={(r) => <RecCard r={r} />} />
    </article>
  );
}
