import Link from 'next/link';
import { ButtonLink, linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadDeals } from '@/lib/data/pipeline';
import { formatGbp } from '@/lib/money';
import { board, chance, STAGE_HINTS, STAGE_NAMES, stepStage } from '@/lib/pipeline';
import { addDays, formatPlainDate, londonDate } from '@/lib/time';
import { moveDeal } from './actions';

export const metadata = { title: 'Pipeline · IronBridge HQ' };

const arrow =
  'inline-flex min-h-9 min-w-9 items-center justify-center rounded-full border border-line text-sm text-charcoal hover:bg-paper';

/** The sales pipeline as a board: a column per open stage, with totals. */
export default async function PipelinePage() {
  const session = await requireSession('/pipeline');
  const canWrite = session.modules.crm === 'edit' || session.modules.crm === 'manage';
  const deals = await loadDeals();
  const today = londonDate(new Date().toISOString());
  const b = board(deals);
  const since = addDays(today, -90);
  const won = deals.filter((d) => d.stage === 'won' && (d.closed_on ?? '') >= since);
  const lost = deals.filter((d) => d.stage === 'lost' && (d.closed_on ?? '') >= since);
  const sum = (rows: { value_gbp: number }[]) => rows.reduce((s, d) => s + d.value_gbp, 0);

  return (
    <>
      <PageHeader
        title="Pipeline"
        eyebrow="CRM"
        actions={canWrite && <ButtonLink href="/pipeline/new">New deal</ButtonLink>}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            [
              'In the pipeline',
              formatGbp(b.total),
              `${b.columns.reduce((s, c) => s + c.items.length, 0)} open deals`,
            ],
            ['Weighted', formatGbp(b.weighted), 'value × chance of winning'],
            ['Won, last 90 days', formatGbp(sum(won)), `${won.length} deals`],
            ['Lost, last 90 days', formatGbp(sum(lost)), `${lost.length} deals`],
          ] as const
        ).map(([title, value, note]) => (
          <div key={title} className="rounded-tile border border-line bg-surface p-4">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
            <p className="mt-1 font-display text-2xl font-semibold">{value}</p>
            <p className="text-xs text-muted">{note}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 overflow-x-auto pb-2 lg:grid-cols-4">
        {b.columns.map((c) => (
          <section
            key={c.stage}
            aria-labelledby={`col-${c.stage}`}
            className="min-w-64 rounded-tile border border-line bg-paper p-3"
          >
            <h2 id={`col-${c.stage}`} className="font-display font-semibold">
              {STAGE_NAMES[c.stage]}{' '}
              <span className="text-sm font-normal text-muted">({c.items.length})</span>
            </h2>
            <p className="text-xs text-muted">{STAGE_HINTS[c.stage]}</p>
            <p className="mt-1 mb-3 text-sm">
              {formatGbp(c.total)}{' '}
              <span className="text-muted">· weighted {formatGbp(c.weighted)}</span>
            </p>
            <ul className="flex flex-col gap-2">
              {c.items.map((d) => {
                const back = stepStage(d.stage, -1);
                const next = stepStage(d.stage, 1);
                const late = d.expected_close && d.expected_close < today;
                return (
                  <li key={d.id} className="rounded-tile border border-line bg-surface p-3 text-sm">
                    <Link className={`${linkClass} font-semibold`} href={`/pipeline/${d.id}`}>
                      {d.title}
                    </Link>
                    <p className="text-muted">{d.organisation?.name}</p>
                    <p className="mt-1">
                      {formatGbp(d.value_gbp)} <span className="text-muted">· {chance(d)}%</span>
                    </p>
                    {d.expected_close && (
                      <p className={late ? 'text-iron' : 'text-muted'}>
                        {late ? 'Decision was due ' : 'Decision by '}
                        {formatPlainDate(d.expected_close)}
                      </p>
                    )}
                    {canWrite && (
                      <div className="mt-2 flex gap-2">
                        {back && (
                          <form action={moveDeal}>
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="stage" value={back} />
                            <button
                              type="submit"
                              className={arrow}
                              aria-label={`Move ${d.title} back to ${STAGE_NAMES[back]}`}
                            >
                              ‹
                            </button>
                          </form>
                        )}
                        {next && (
                          <form action={moveDeal}>
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="stage" value={next} />
                            <button
                              type="submit"
                              className={arrow}
                              aria-label={`Move ${d.title} on to ${STAGE_NAMES[next]}`}
                            >
                              ›
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {(won.length > 0 || lost.length > 0) && (
        <p className="mt-6 text-sm text-muted">
          Won and lost deals stay on each deal&apos;s page and on the company&apos;s Money tab.
        </p>
      )}
    </>
  );
}
