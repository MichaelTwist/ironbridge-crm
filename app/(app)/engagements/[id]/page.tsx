import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { ActivityPanel, DiaryPanel, NotesPanel } from '@/components/RecordPanels';
import {
  Badge,
  ButtonLink,
  Empty,
  Facts,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { contactOptions } from '@/lib/data/options';
import { loadClientCredits } from '@/lib/data/credits';
import { loadFramework, loadGateChecks } from '@/lib/data/framework';
import { CreditSummary } from '@/components/CreditSummary';
import { loadProgramme } from '@/lib/data/programme';
import { stageStatus } from '@/lib/framework';
import { formatGbp } from '@/lib/money';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { addEngagementContact, removeEngagementContact, setEngagementArchived } from '../actions';
import { EngagementTabs } from '@/components/RecordTabs';

type Props = { params: Promise<{ id: string }> };

export default async function EngagementPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/engagements/${id}`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('engagement')
      .select(
        '*, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name), lead:contact!engagement_tenant_id_lead_contact_id_fkey(id, first_name, last_name)',
      )
      .eq('id', id)
      .maybeSingle(),
    'engagement',
  );
  if (!e) notFound();
  const people = must(
    await supabase
      .from('engagement_contact')
      .select(
        'id, role, contact:contact!engagement_contact_tenant_id_contact_id_fkey(id, first_name, last_name, job_title)',
      )
      .eq('engagement_id', id),
    'people',
  );
  const options = session.canWrite ? await contactOptions() : [];
  const linked = new Set(people.map((p) => p.contact?.id));
  const [programme, framework, checks] = await Promise.all([
    loadProgramme(id, e.start_date),
    loadFramework(),
    loadGateChecks(id),
  ]);
  const credits = e.organisation
    ? await loadClientCredits(e.organisation.id, framework.credits)
    : null;
  const ticked = new Set(checks.map((c) => c.gate_item_id));
  const stages = framework.stages.map((s) => {
    const items = framework.gateItems.filter((g) => g.stage_id === s.id);
    return {
      s,
      done: items.filter((g) => ticked.has(g.id)).length,
      of: items.length,
      status: stageStatus({
        gateItems: items.length,
        ticked: items.filter((g) => ticked.has(g.id)).length,
        taskPercents: programme.tasks
          .filter((t) => t.stage_id === s.id)
          .map((t) => t.percent_complete),
      }),
    };
  });
  const today = londonDate(new Date().toISOString());
  const nextUp = programme.schedule
    ? programme.tasks
        .filter((t) => t.percent_complete < 100)
        .map((t) => ({ t, s: programme.schedule!.tasks.get(t.id)! }))
        .sort((a, b) => a.s.start.localeCompare(b.s.start))
        .slice(0, 3)
    : [];

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/engagements">
          Engagements
        </Link>
      </nav>
      <PageHeader
        title={`${e.ref} ${e.title}`}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={e.status}>{label(e.status)}</Badge>
            {e.organisation && (
              <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
                {e.organisation.name}
              </Link>
            )}
            {e.archived_at && <Badge tone="on_hold">Archived</Badge>}
          </span>
        }
        actions={
          session.canWrite && (
            <>
              <ButtonLink
                href={`/books/new?kind=quote&organisation_id=${e.organisation_id}&engagement_id=${id}`}
              >
                New quote
              </ButtonLink>
              <ButtonLink href={`/engagements/${id}/edit`} quiet>
                Edit
              </ButtonLink>
              <form action={setEngagementArchived}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="archive" value={e.archived_at ? 'false' : 'true'} />
                <button type="submit" className={quietButton}>
                  {e.archived_at ? 'Restore' : 'Archive'}
                </button>
              </form>
            </>
          )
        }
      />
      <EngagementTabs id={id} current="overview" />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel>
            <Facts
              items={[
                [
                  'Lead contact',
                  e.lead && (
                    <Link className={linkClass} href={`/contacts/${e.lead.id}`}>
                      {e.lead.first_name} {e.lead.last_name}
                    </Link>
                  ),
                ],
                ['Start', e.start_date && formatPlainDate(e.start_date)],
                ['End', e.end_date && formatPlainDate(e.end_date)],
                ['Value', formatGbp(e.value_gbp)],
                [
                  'Client folder',
                  e.folder_url && (
                    <a
                      className={linkClass}
                      href={e.folder_url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Open folder
                    </a>
                  ),
                ],
              ]}
            />
            {e.summary && <p className="mt-4 whitespace-pre-wrap">{e.summary}</p>}
          </Panel>
          {stages.length > 0 && (
            <Panel
              title={framework.name}
              actions={
                <Link className={`${linkClass} text-sm`} href={`/engagements/${id}/framework`}>
                  Stages and gates
                </Link>
              }
            >
              <ol className="grid gap-2 sm:grid-cols-5">
                {stages.map(({ s, done, of, status }) => (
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
                        ? 'Gate passed'
                        : status === 'in_progress'
                          ? `In progress · ${done}/${of}`
                          : 'Not started'}
                    </span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
          <Panel
            title="Programme"
            actions={
              <Link className={`${linkClass} text-sm`} href={`/engagements/${id}/programme`}>
                {programme.tasks.length ? 'Open Gantt chart' : 'Plan the programme'}
              </Link>
            }
          >
            {programme.tasks.length === 0 ? (
              <Empty>No programme yet.</Empty>
            ) : (
              <>
                <p className="text-sm">
                  {programme.percent}% complete
                  {programme.schedule?.finish &&
                    ` · forecast finish ${formatPlainDate(programme.schedule.finish)}`}
                  {e.end_date &&
                    programme.schedule?.finish &&
                    programme.schedule.finish > e.end_date && (
                      <span className="text-iron"> (after the agreed end)</span>
                    )}
                </p>
                <progress
                  value={programme.percent}
                  max={100}
                  aria-label="Programme progress"
                  className="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-network [&::-webkit-progress-bar]:bg-paper [&::-webkit-progress-value]:bg-network"
                />
                {nextUp.length > 0 && (
                  <ul className="mt-3 divide-y divide-line text-sm">
                    {nextUp.map(({ t, s }) => (
                      <li key={t.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                        <Link className={linkClass} href={`/engagements/${id}/programme/${t.id}`}>
                          {t.name}
                        </Link>
                        <span className={s.finish < today ? 'text-iron' : 'text-muted'}>
                          {t.percent_complete}% · due {formatPlainDate(s.finish)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Panel>
          <Panel title="People">
            {people.length === 0 ? (
              <Empty>No people linked yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {people.map(
                  (p) =>
                    p.contact && (
                      <li
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <span>
                          <Link className={linkClass} href={`/contacts/${p.contact.id}`}>
                            {p.contact.first_name} {p.contact.last_name}
                          </Link>
                          {p.role && <span className="text-sm text-muted"> · {p.role}</span>}
                        </span>
                        {session.canWrite && (
                          <form action={removeEngagementContact}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="engagement_id" value={id} />
                            <button
                              type="submit"
                              className="min-h-8 text-sm text-muted underline underline-offset-4"
                            >
                              Remove
                            </button>
                          </form>
                        )}
                      </li>
                    ),
                )}
              </ul>
            )}
            {session.canWrite && (
              <ActionForm
                action={addEngagementContact}
                className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end"
              >
                <input type="hidden" name="engagement_id" value={id} />
                <Select
                  name="contact_id"
                  label="Add a person"
                  blank="Choose…"
                  required
                  options={options.filter((o) => !linked.has(o.value))}
                />
                <TextInput name="role" label="Role" />
                <SubmitButton>Add</SubmitButton>
              </ActionForm>
            )}
          </Panel>
          <NotesPanel target="engagement" recordId={id} canWrite={session.canWrite} />
        </div>
        <div className="space-y-6">
          {credits && e.organisation && (
            <CreditSummary
              organisationId={e.organisation.id}
              credits={credits}
              settings={framework.credits}
              engagementId={id}
            />
          )}
          <Panel
            title="Time"
            actions={
              <Link className={`${linkClass} text-sm`} href={`/engagements/${id}/time`}>
                {session.canWrite ? 'Log time' : 'View time'}
              </Link>
            }
          >
            <p className="text-sm text-muted">Billed on: {label(e.billing_mode)}.</p>
          </Panel>
          <DiaryPanel target="engagement" recordId={id} canWrite={session.canWrite} />
          <ActivityPanel entityType="engagement" entityId={id} />
        </div>
      </div>
    </>
  );
}
