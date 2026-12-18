import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { Swimlane, ValueStream } from '@/components/maps/MapDrawings';
import { DownloadPng } from '@/components/maps/MapPng';
import { PrintButton } from '@/components/PrintButton';
import { btn2Cls } from '@/components/maps/kit';
import { needRead, db } from '@/lib/maps-server';
import { loadMap } from '@/lib/data/maps';
import { MAP_KIND_LABEL, VALUE_LABEL, fileSlug, minutesLabel } from '@/lib/maps';
import { formatPence, formatPenceWhole } from '@/components/maps/kit';
import { longDate, today } from '@/components/maps/kit';

/** The map ready to print or save as PDF, or download as an image (REQ-114). */
export default async function MapPrint({ params }: { params: Promise<{ id: string }> }) {
  await needRead('delivery');
  const { id } = await params;
  const m = await loadMap(await db(), id);
  if (!m) notFound();
  const f = m.figures;
  const fig = new Map(f.steps.map((s) => [s.id, s]));
  return (
    <article className="print-page mx-auto max-w-6xl bg-surface p-6 font-sans">
      <div className="mb-4 flex gap-2 print:hidden">
        <Link href={`/maps/${id}`} className={btn2Cls}>
          ← Back to the map
        </Link>
        <PrintButton />
        <DownloadPng
          title={m.map.title}
          company={m.process.company}
          lanes={m.lanes}
          steps={m.steps}
          file={fileSlug(m.map.title)}
        />
      </div>
      <header className="mb-4 flex items-start justify-between gap-4">
        <Logo width={240} />
        <div className="text-right text-sm">
          <div className="font-display text-xl font-semibold">{m.map.title}</div>
          <div>
            {m.process.company} · {m.process.name} · {MAP_KIND_LABEL[m.map.kind]}
          </div>
          <div className="text-muted">Living process map · {longDate(today())}</div>
        </div>
      </header>
      <dl className="mb-4 grid grid-cols-3 gap-2 text-sm md:grid-cols-6">
        {[
          ['Hours a month', `${f.hours_per_month}`],
          ['Cost per year', formatPenceWhole(f.cost_per_year_pence)],
          ['Waste per year', `${formatPenceWhole(f.waste_per_year_pence)} (${f.waste_percent}%)`],
          ['Lead time', minutesLabel(f.lead_time_minutes)],
          ['Cycle efficiency', `${f.cycle_efficiency_percent}%`],
          ['Handoffs', String(f.handoffs)],
        ].map(([k, v]) => (
          <div key={k} className="rounded border border-line p-2">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <Swimlane title={m.map.title} lanes={m.lanes} steps={m.steps} fit />
      <h2 className="mt-6 mb-2 font-display font-semibold">Value stream</h2>
      <ValueStream
        steps={m.steps}
        totals={{
          lead: f.lead_time_minutes,
          touch: f.touch_minutes,
          wait: f.wait_minutes,
          efficiency: f.cycle_efficiency_percent,
          handoffs: f.handoffs,
        }}
      />
      <h2 className="mt-6 mb-2 font-display font-semibold">Steps</h2>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="p-1">#</th>
            <th className="p-1">Step</th>
            <th className="p-1">Lane</th>
            <th className="p-1">Value</th>
            <th className="p-1 text-right">Touch</th>
            <th className="p-1 text-right">Wait</th>
            <th className="p-1 text-right">Times a month</th>
            <th className="p-1 text-right">Cost per year</th>
            <th className="p-1">Times</th>
          </tr>
        </thead>
        <tbody>
          {m.steps.map((s) => (
            <tr key={s.id} className="border-t border-line">
              <td className="p-1">{s.sort + 1}</td>
              <td className="p-1">{s.name}</td>
              <td className="p-1">{m.lanes.find((l) => l.id === s.lane_id)?.name}</td>
              <td className="p-1">{VALUE_LABEL[s.value]}</td>
              <td className="p-1 text-right">{minutesLabel(s.touch_minutes)}</td>
              <td className="p-1 text-right">{minutesLabel(s.wait_minutes)}</td>
              <td className="p-1 text-right">{s.per_month}</td>
              <td className="p-1 text-right">
                {formatPence(fig.get(s.id)?.cost_per_year_pence ?? 0)}
              </td>
              <td className="p-1">{s.measured ? 'Measured' : 'Estimated'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}
