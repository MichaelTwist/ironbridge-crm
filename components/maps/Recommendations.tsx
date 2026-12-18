import type { ReactNode } from 'react';
import { Badge, formatPence, formatPenceWhole } from './kit';
import { BANDS, BAND_LABEL, type Band, type ClientRec } from '@/lib/recommendations';

const BAND_NOTE: Record<Band, string> = {
  fix_first: 'Change the process before building anything.',
  quick_win: 'Pay for themselves within a few months.',
  bigger_build: 'Worth doing, with a longer payback or more care needed.',
  not_yet: 'Not worth building yet.',
};

const EASE = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const RISK_TONE = { low: 'good', medium: 'warn', high: 'bad' } as const;
const RISK_SHAPE = { low: '●', medium: '◆', high: '▲' };

export type StaffExtras = {
  ingots?: number;
  creditName?: string;
  stepLinks?: { name: string; href: string }[];
};

/** One recommendation card; staff see Ingots and step links, clients see pounds only (REQ-058). */
export function RecCard({
  r,
  extras,
  actions,
}: {
  r: ClientRec;
  extras?: StaffExtras;
  actions?: ReactNode;
}) {
  const fig = (k: string, v: ReactNode) => (
    <div>
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
  return (
    <article
      className="mb-3 rounded-[var(--radius-tile)] border border-line bg-surface p-3"
      data-rec={`${r.process}|${r.buildType}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-display font-semibold text-charcoal">
          {r.rank}. {r.buildName}: {r.process}
        </h3>
        <div className="flex flex-wrap gap-1">
          <Badge tone={RISK_TONE[r.risk]}>
            <span aria-hidden="true">{RISK_SHAPE[r.risk]}</span>{' '}
            {r.risk[0]!.toUpperCase() + r.risk.slice(1)} risk
          </Badge>
          <Badge tone={r.confidence === 'measured' ? 'good' : 'plain'}>
            {r.confidence === 'measured' ? 'Measured' : 'Estimated'}
          </Badge>
          {r.notSignedOff ? <Badge tone="warn">Not signed off by the client</Badge> : null}
          {r.aiImpactAssessmentNeeded ? (
            <Badge tone="bad">AI impact assessment needed</Badge>
          ) : null}
        </div>
      </div>
      <p className="mt-1 text-sm">{r.why}</p>
      {r.band !== 'fix_first' ? <p className="mt-1 text-sm text-muted">{r.clientWording}</p> : null}
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {fig('Saving per year', formatPence(r.savingPerYearPence))}
        {fig('Hours saved a month', r.hoursSavedPerMonth.toFixed(2))}
        {fig('Full-time staff saved', r.fteSaved.toFixed(2))}
        {fig(
          'Effort',
          extras?.ingots !== undefined
            ? `${extras.ingots} ${extras.creditName ?? 'Ingots'} (${formatPenceWhole(r.effortPence)})`
            : formatPenceWhole(r.effortPence),
        )}
        {fig(
          'Pays back in',
          r.paybackMonths === null ? 'No saving' : `${r.paybackMonths.toFixed(1)} months`,
        )}
        {fig('Ease', EASE[r.ease])}
      </dl>
      <p className="mt-2 text-xs text-muted">
        From:{' '}
        {extras?.stepLinks
          ? extras.stepLinks.map((s, i) => (
              <span key={s.href}>
                {i ? ', ' : ''}
                <a href={s.href} className="text-network underline-offset-2 hover:underline">
                  {s.name}
                </a>
              </span>
            ))
          : r.steps.join(', ')}
        {r.systems.length ? ` · Systems: ${r.systems.join(', ')}` : ''}
      </p>
      {actions ? <div className="mt-2 flex flex-wrap items-start gap-2">{actions}</div> : null}
    </article>
  );
}

/** The four bands in order (REQ-131). */
export function RecBands({ recs, card }: { recs: ClientRec[]; card: (r: ClientRec) => ReactNode }) {
  return (
    <>
      {BANDS.map((band) => {
        const inBand = recs.filter((r) => r.band === band).sort((a, b) => a.rank - b.rank);
        return (
          <section key={band} className="mb-5" aria-labelledby={`band-${band}`}>
            <h2 id={`band-${band}`} className="font-display text-lg font-semibold text-charcoal">
              {BAND_LABEL[band]} <span className="text-sm text-muted">({inBand.length})</span>
            </h2>
            <p className="mb-2 text-sm text-muted">{BAND_NOTE[band]}</p>
            {inBand.length ? (
              inBand.map((r) => <div key={`${r.process}|${r.buildType}`}>{card(r)}</div>)
            ) : (
              <p className="text-sm text-muted">Nothing here.</p>
            )}
          </section>
        );
      })}
    </>
  );
}
