import { redirect } from 'next/navigation';
import { ActionForm, SubmitButton, TextInput } from '@/components/ActionForm';
import { ScoreDial } from '@/components/ScoreDial';
import { Empty, PageHeader, Panel } from '@/components/ui';
import { CLIENT_CREDIT_LABEL, clientHours } from '@/lib/credits';
import { loadPortal } from '@/lib/data/portal';
import { CATEGORIES, CATEGORY_LABELS } from '@/lib/discovery';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { PortalMaps, type PortalMap } from '@/components/maps/PortalMaps';
import { PortalRecommendations, type PortalRecs } from '@/components/maps/PortalRecommendations';
import { commentOnMap, signGate, signOffMap, withdrawGate } from './actions';

type Props = {
  searchParams: Promise<{ signed?: string; withdrawn?: string; done?: string; error?: string }>;
};

const gbp = (v: number) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(v);
const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB');

/** The client's own progress, value and prepaid time, and stage sign-off. */
export default async function PortalPage({ searchParams }: Props) {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) redirect('/sign-in?next=/portal');
  if (claims.claims.aal !== 'aal2') redirect('/mfa?next=/portal');
  const p = await loadPortal();
  const params = await searchParams;

  if (!p)
    return (
      <>
        <PageHeader title="Client portal" />
        <Panel>
          <p className="text-sm">
            This sign-in doesn&apos;t have access to a client portal. If you think it should, please
            contact your IronBridge consultant.
          </p>
        </Panel>
      </>
    );

  const b = p.balance;
  const [maps, recs] = await Promise.all([
    supabase.rpc('portal_maps'),
    supabase.rpc('portal_recommendations'),
  ]);
  return (
    <>
      <PageHeader
        title={p.organisation}
        eyebrow={p.firstName ? `Welcome, ${p.firstName}` : 'Client portal'}
      />
      {(params.signed || params.withdrawn) && (
        <p role="status" className="mb-4 rounded-tile bg-ok-soft px-3 py-2 text-sm text-ok">
          {params.signed
            ? 'Thank you, the stage is signed off.'
            : 'Your sign-off has been withdrawn.'}
        </p>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [
            `${CLIENT_CREDIT_LABEL} left`,
            clientHours(Math.max(0, b.available), p.perHour),
            b.low ? 'Running low' : null,
          ],
          ['Waste found', `${gbp(p.wasteGbpYear)} per year`, null],
          [
            'Saved so far',
            `${gbp(p.savedGbpMonth)} a month`,
            [
              p.savedHoursMonth ? `${n1(p.savedHoursMonth)} hours a month` : null,
              p.mapSavingGbpYear
                ? `includes ${gbp(p.mapSavingGbpYear)} per year from improved processes`
                : null,
            ]
              .filter(Boolean)
              .join('; ') || null,
          ],
          [
            'Compliance',
            `${p.compliance.green} green`,
            `${p.compliance.amber} amber · ${p.compliance.red} red`,
          ],
        ].map(([k, v, sub]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-xl font-semibold">{v}</p>
            {sub && <p className="text-sm text-muted">{sub}</p>}
          </div>
        ))}
      </div>
      {b.lots.length > 0 && (
        <p className="mb-6 text-sm text-muted">
          {b.lots
            .map((l) =>
              l.expires
                ? `${clientHours(l.remaining, p.perHour)} to use by ${formatPlainDate(l.expires)}`
                : `${clientHours(l.remaining, p.perHour)} with no expiry`,
            )
            .join(' · ')}
        </p>
      )}

      <div className="space-y-6">
        <Panel title={`Where we are with ${p.frameworkName}`}>
          {p.engagements.length === 0 ? (
            <Empty>No work in progress yet.</Empty>
          ) : (
            <ul className="space-y-8">
              {p.engagements.map((e) => (
                <li key={e.id}>
                  <p className="font-semibold">
                    {e.title}{' '}
                    <span className="text-sm font-normal text-muted">
                      {label(e.status)} · {e.percent}% done
                    </span>
                  </p>
                  <ol className="mt-3 grid gap-2 sm:grid-cols-5">
                    {e.stages.map((s) => (
                      <li
                        key={s.id}
                        className={`rounded-tile border p-3 text-sm ${
                          s.status === 'gate_passed'
                            ? 'border-ok bg-ok-soft'
                            : s.status === 'in_progress'
                              ? 'border-network bg-network-soft'
                              : 'border-line'
                        }`}
                      >
                        <span className="block font-semibold">{s.name}</span>
                        <span className="text-xs text-muted">
                          {s.signedOff
                            ? `Signed off by ${s.signedOff.by}, ${formatPlainDate(londonDate(s.signedOff.at))}`
                            : s.status === 'gate_passed'
                              ? 'Ready for your sign-off'
                              : s.status === 'in_progress'
                                ? 'In progress'
                                : 'Not started'}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {e.stages
                    .filter((s) => s.canSign || s.signedOff)
                    .map((s) => (
                      <details key={s.id} className="mt-3 rounded-tile border border-line p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          {s.canSign ? `Sign off ${s.name}` : `Withdraw your sign-off of ${s.name}`}
                        </summary>
                        <div className="mt-3 max-w-md">
                          <ActionForm action={s.canSign ? signGate : withdrawGate}>
                            <input type="hidden" name="engagement_id" value={e.id} />
                            <input type="hidden" name="stage_id" value={s.id} />
                            <p className="text-sm text-muted">
                              {s.canSign
                                ? `Every check for ${s.name} is complete. Signing off confirms you are happy for the work to move on.`
                                : 'Tell us what needs another look. Your consultant will be in touch.'}
                            </p>
                            <TextInput name="signed_name" label="Your full name" required />
                            <TextInput name="note" label="Comments (optional)" />
                            <SubmitButton>
                              {s.canSign ? 'Sign off' : 'Withdraw sign-off'}
                            </SubmitButton>
                          </ActionForm>
                        </div>
                      </details>
                    ))}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Bridge Score">
          {!p.score ? (
            <Empty>No discovery session yet.</Empty>
          ) : (
            <>
              <div className="flex flex-wrap justify-around gap-6">
                <ScoreDial label="Overall" score={p.score.latest.overall} />
                {CATEGORIES.map((c) => (
                  <ScoreDial key={c} label={CATEGORY_LABELS[c]} score={p.score!.latest[c]} />
                ))}
              </div>
              {p.score.first && p.score.first.overall !== null && (
                <p className="mt-4 text-sm">
                  Overall score {p.score.first.overall} on {formatPlainDate(p.score.first.held_on)},
                  now {p.score.latest.overall} ({formatPlainDate(p.score.latest.held_on)}).
                </p>
              )}
            </>
          )}
        </Panel>
        {p.improvements.length > 0 && (
          <Panel title="Improvements in place">
            <ul className="divide-y divide-line text-sm">
              {p.improvements.map((t) => (
                <li key={t.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{t.title}</span>
                  <span className="text-muted">
                    {t.hours !== null && `${n1(t.hours)} hours`}
                    {t.gbp !== null && ` · ${gbp(t.gbp)}`} a month
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
      {params.done && (
        <p role="status" className="mt-6 rounded-tile bg-ok-soft px-4 py-3 text-sm text-ok">
          {params.done}
        </p>
      )}
      {params.error && (
        <p role="alert" className="mt-6 rounded-tile bg-iron-soft px-4 py-3 text-sm text-iron">
          {params.error}
        </p>
      )}
      <PortalMaps
        maps={(maps.data ?? []) as PortalMap[]}
        comment={(id) => commentOnMap.bind(null, id)}
        signOff={(id) => signOffMap.bind(null, id)}
      />
      <PortalRecommendations data={(recs.data ?? null) as PortalRecs} />
    </>
  );
}
