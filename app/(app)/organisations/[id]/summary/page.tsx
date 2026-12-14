import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ScoreDial } from '@/components/ScoreDial';
import { Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { CLIENT_CREDIT_LABEL, clientHours } from '@/lib/credits';
import { loadClientCredits } from '@/lib/data/credits';
import { isUuid, must } from '@/lib/data/db';
import { loadDiscoverySessions } from '@/lib/data/discovery';
import { loadFramework, loadGateChecks } from '@/lib/data/framework';
import { loadProgramme } from '@/lib/data/programme';
import { loadRegisters } from '@/lib/data/registers';
import { CATEGORIES, CATEGORY_LABELS, processWasteGbpYear } from '@/lib/discovery';
import { stageStatus } from '@/lib/framework';
import { weightedPercent } from '@/lib/programme';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate } from '@/lib/time';
import { ClientTabs } from '@/components/RecordTabs';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Client summary · IronBridge CRM' };

const gbp = (v: number) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(v);
const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB');

/**
 * The client's progress at a glance: summaries only, no internal notes, time sheets or costs.
 * It is the page the client login (phase 5b) will show, so it reads only what a client may see.
 */
export default async function ClientSummaryPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  await requireSession(`/organisations/${id}/summary`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('id, name').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  const f = await loadFramework();
  const [credits, sessions, registers, engRes] = await Promise.all([
    loadClientCredits(id, f.credits),
    loadDiscoverySessions(id),
    loadRegisters(id),
    supabase
      .from('engagement')
      .select('id, ref, title, status, start_date')
      .eq('organisation_id', id)
      .is('archived_at', null)
      .in('status', ['proposed', 'active', 'on_hold'])
      .order('ref'),
  ]);
  const engagements = await Promise.all(
    must(engRes, 'engagements').map(async (e) => {
      const [programme, checks] = await Promise.all([
        loadProgramme(e.id, e.start_date),
        loadGateChecks(e.id),
      ]);
      const ticked = new Set(checks.map((c) => c.gate_item_id));
      return {
        e,
        percent: weightedPercent(
          programme.tasks.map((t) => ({
            durationDays: t.duration_days,
            percent: t.percent_complete,
          })),
        ),
        finish: programme.schedule?.finish ?? null,
        stages: f.stages.map((s) => {
          const items = f.gateItems.filter((g) => g.stage_id === s.id);
          return {
            s,
            status: stageStatus({
              gateItems: items.length,
              ticked: items.filter((g) => ticked.has(g.id)).length,
              taskPercents: programme.tasks
                .filter((t) => t.stage_id === s.id)
                .map((t) => t.percent_complete),
            }),
          };
        }),
      };
    }),
  );
  const latest = sessions[0];
  const first = sessions.at(-1);
  const b = credits.balance;
  const waste = registers.processes.reduce((s, p) => s + (processWasteGbpYear(p) ?? 0), 0);
  const embedded = registers.trials.filter((t) => t.decision === 'embed');
  const savedMonth = embedded.reduce((s, t) => s + (t.gbp_saved_month ?? 0), 0);
  const hoursMonth = embedded.reduce((s, t) => s + (t.hours_saved_month ?? 0), 0);
  const rag = (r: string) => registers.compliance.filter((c) => c.rag === r).length;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href={`/organisations/${id}`}>
          {org.name}
        </Link>
      </nav>
      <PageHeader title={`Progress summary: ${org.name}`} eyebrow="What the client sees" />
      <ClientTabs id={id} current="summary" />
      <p className="mb-6 max-w-2xl text-sm text-muted">
        A plain summary for the client: progress through {f.name}, value found and saved, and their
        prepaid time. It never shows the internal {f.credits.credit_name} name. No internal notes,
        time sheets or costs. This is the page the client login will show.
      </p>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [
            `${CLIENT_CREDIT_LABEL} left`,
            clientHours(b.available, Number(f.credits.credits_per_hour)),
            b.low ? 'Running low' : null,
          ],
          ['Waste found', `${gbp(waste)} a year`, null],
          [
            'Saved so far',
            `${gbp(savedMonth)} a month`,
            hoursMonth ? `${n1(hoursMonth)} hours a month` : null,
          ],
          ['Compliance', `${rag('green')} green`, `${rag('amber')} amber · ${rag('red')} red`],
        ].map(([k, v, sub]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-xl font-semibold">{v}</p>
            {sub && <p className="text-sm text-muted">{sub}</p>}
          </div>
        ))}
      </div>
      <div className="space-y-6">
        <Panel title="Where we are">
          {engagements.length === 0 ? (
            <Empty>No work in progress.</Empty>
          ) : (
            <ul className="space-y-6">
              {engagements.map(({ e, percent, finish, stages }) => (
                <li key={e.id}>
                  <p className="font-semibold">
                    {e.title}{' '}
                    <span className="text-sm font-normal text-muted">
                      {label(e.status)} · {percent}% done
                      {finish ? ` · due to finish ${formatPlainDate(finish)}` : ''}
                    </span>
                  </p>
                  <ol className="mt-2 grid gap-2 sm:grid-cols-5">
                    {stages.map(({ s, status }) => (
                      <li
                        key={s.id}
                        className={`rounded-tile border p-2 text-sm ${
                          status === 'gate_passed'
                            ? 'border-ok bg-ok-soft'
                            : status === 'in_progress'
                              ? 'border-network bg-network-soft'
                              : 'border-line'
                        }`}
                      >
                        <span className="block font-semibold">{s.name}</span>
                        <span className="text-xs text-muted">
                          {status === 'gate_passed'
                            ? 'Done'
                            : status === 'in_progress'
                              ? 'In progress'
                              : 'Not started'}
                        </span>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Bridge Score">
          {!latest ? (
            <Empty>No discovery yet.</Empty>
          ) : (
            <>
              <div className="flex flex-wrap justify-around gap-6">
                <ScoreDial label="Overall" score={latest.score.overall} />
                {CATEGORIES.map((c) => (
                  <ScoreDial key={c} label={CATEGORY_LABELS[c]} score={latest.score[c]} />
                ))}
              </div>
              {first && first.id !== latest.id && first.score.overall !== null && (
                <p className="mt-4 text-sm">
                  Overall score {first.score.overall} on {formatPlainDate(first.held_on)}, now{' '}
                  {latest.score.overall} ({formatPlainDate(latest.held_on)}).
                </p>
              )}
            </>
          )}
        </Panel>
        {embedded.length > 0 && (
          <Panel title="Improvements in place">
            <ul className="divide-y divide-line text-sm">
              {embedded.map((t) => (
                <li key={t.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{t.title}</span>
                  <span className="text-muted">
                    {t.hours_saved_month !== null && `${n1(t.hours_saved_month)} hours`}
                    {t.gbp_saved_month !== null && ` · ${gbp(t.gbp_saved_month)}`} a month
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
