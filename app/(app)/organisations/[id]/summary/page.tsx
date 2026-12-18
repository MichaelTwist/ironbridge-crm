import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ScoreDial } from '@/components/ScoreDial';
import {
  Badge,
  Empty,
  fieldClass,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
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
import { grantPortalAccess, revokePortalAccess } from './actions';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ portal?: string }>;
};

export const metadata = { title: 'Client summary · IronBridge HQ' };

const gbp = (v: number) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(v);
const PORTAL_MESSAGES: Record<string, string> = {
  granted: 'Access given. Their sign-in is being set up; tell them the portal address below.',
  revoked: 'Access removed. They can no longer see anything.',
  taken: 'That email already has portal access.',
  noemail: 'That contact needs an email address first.',
  failed: 'That did not save. Please try again.',
};
const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB');

/**
 * The client's progress at a glance: summaries only, no internal notes, time sheets or costs.
 * It is the page the client login (phase 5b) will show, so it reads only what a client may see.
 */
export default async function ClientSummaryPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/organisations/${id}/summary`);
  const { portal } = await searchParams;
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('id, name').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  const f = await loadFramework();
  const [access, people, host] = await Promise.all([
    supabase
      .from('portal_access')
      .select(
        'id, email, account_ready_at, revoked_at, created_at, contact:contact!portal_access_tenant_id_contact_id_fkey(first_name, last_name)',
      )
      .eq('organisation_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('contact')
      .select('id, first_name, last_name, email')
      .eq('organisation_id', id)
      .is('archived_at', null)
      .not('email', 'is', null)
      .order('last_name'),
    headers().then((h) => h.get('host')),
  ]);
  const accessRows = must(access, 'portal access');
  const live = accessRows.filter((a) => !a.revoked_at);
  const liveEmails = new Set(live.map((a) => a.email));
  const invitable = must(people, 'contacts').filter(
    (c) => c.email && !liveEmails.has(c.email.trim().toLowerCase()),
  );
  const portalUrl = host ? `https://${host}/portal` : '/portal';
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
        time sheets or costs. This is what the client sees in the portal.
      </p>
      <div className="mb-6">
        <Panel title="Client portal">
          {portal && (
            <p
              role="status"
              className="mb-3 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
            >
              {PORTAL_MESSAGES[portal] ?? ''}
            </p>
          )}
          <p className="mb-3 max-w-2xl text-sm text-muted">
            Contacts given access sign in at{' '}
            <span className="font-medium text-charcoal">{portalUrl}</span> with their email and a
            code, then an authenticator app. They see this page for their own company only, and can
            sign off finished stages.
          </p>
          {accessRows.length === 0 ? (
            <Empty>Nobody has portal access yet.</Empty>
          ) : (
            <ul className="mb-3 divide-y divide-line text-sm">
              {accessRows.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {a.contact ? `${a.contact.first_name} ${a.contact.last_name}` : 'Contact'}{' '}
                    <span className="text-muted">{a.email}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {a.revoked_at ? (
                      <Badge tone="on_hold">Removed</Badge>
                    ) : a.account_ready_at ? (
                      <Badge tone="active">Can sign in</Badge>
                    ) : (
                      <Badge tone="proposed">Setting up</Badge>
                    )}
                    {!a.revoked_at && session.role === 'admin' && (
                      <form action={revokePortalAccess}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="organisation_id" value={id} />
                        <button
                          type="submit"
                          className="min-h-11 text-sm text-iron underline underline-offset-4"
                        >
                          Remove access
                        </button>
                      </form>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {session.role === 'admin' &&
            (invitable.length === 0 ? (
              <p className="text-sm text-muted">
                To give someone access, add them as a contact of this company with an email address.
              </p>
            ) : (
              <form action={grantPortalAccess} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="organisation_id" value={id} />
                <div>
                  <label htmlFor="contact_id" className="block text-sm font-medium">
                    Contact
                  </label>
                  <select id="contact_id" name="contact_id" className={fieldClass} required>
                    {invitable.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.first_name} {c.last_name} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className={quietButton}>
                  Give portal access
                </button>
              </form>
            ))}
        </Panel>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [
            `${CLIENT_CREDIT_LABEL} left`,
            clientHours(b.available, Number(f.credits.credits_per_hour)),
            b.low ? 'Running low' : null,
          ],
          ['Waste found', `${gbp(waste)} per year`, null],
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
