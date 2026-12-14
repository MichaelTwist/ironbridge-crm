import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { ScoreDial } from '@/components/ScoreDial';
import { Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { loadDiscoverySessions } from '@/lib/data/discovery';
import { loadFramework } from '@/lib/data/framework';
import { CATEGORIES, CATEGORY_LABELS, suggestedStart } from '@/lib/discovery';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { startDiscovery } from './actions';
import { ClientTabs } from '@/components/RecordTabs';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Discovery · IronBridge CRM' };

export default async function DiscoveryPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/organisations/${id}/discovery`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('id, name').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  const [sessions, f, engagements] = await Promise.all([
    loadDiscoverySessions(id),
    loadFramework(),
    supabase.from('engagement').select('id, ref, title').eq('organisation_id', id).order('ref'),
  ]);
  const latest = sessions[0];
  const start = latest ? suggestedStart(latest.score) : null;
  const startStage = start ? f.stages.find((s) => s.position === start.position) : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/organisations">
          Organisations
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/organisations/${id}`}>
          {org.name}
        </Link>
      </nav>
      <PageHeader title={`Discovery: ${org.name}`} eyebrow="Bridge Score" />
      <ClientTabs id={id} current="discovery" />
      <div className="space-y-6">
        <Panel
          title={latest ? `Bridge Score (${formatPlainDate(latest.held_on)})` : 'Bridge Score'}
        >
          {!latest ? (
            <Empty>No discovery yet. Start a session below to score where the business is.</Empty>
          ) : (
            <>
              <div className="flex flex-wrap justify-around gap-6">
                <ScoreDial label="Overall" score={latest.score.overall} />
                {CATEGORIES.map((c) => (
                  <ScoreDial key={c} label={CATEGORY_LABELS[c]} score={latest.score[c]} />
                ))}
              </div>
              {start && (
                <p className="mt-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network">
                  Suggested starting point:{' '}
                  <strong>{startStage ? startStage.name : `stage ${start.position}`}</strong>.{' '}
                  {start.reason}
                </p>
              )}
            </>
          )}
        </Panel>
        <Panel title="Sessions">
          {sessions.length === 0 ? (
            <Empty>No sessions yet.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link className={linkClass} href={`/organisations/${id}/discovery/${s.id}`}>
                    {formatPlainDate(s.held_on)}
                  </Link>
                  <span className="text-sm text-muted">
                    {s.score.overall === null
                      ? 'Not scored yet'
                      : `Overall ${s.score.overall} · ${CATEGORIES.map(
                          (c) => `${CATEGORY_LABELS[c]} ${s.score[c] ?? '–'}`,
                        ).join(' · ')}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {session.canWrite && (
          <Panel title="Start a session">
            <ActionForm action={startDiscovery} className="max-w-2xl space-y-4">
              <input type="hidden" name="organisation_id" value={id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  name="held_on"
                  label="Date"
                  type="date"
                  required
                  defaultValue={londonDate(new Date().toISOString())}
                />
                <Select
                  name="engagement_id"
                  label="Engagement"
                  blank="None yet"
                  options={must(engagements, 'engagements').map((e) => ({
                    value: e.id,
                    label: `${e.ref} ${e.title}`,
                  }))}
                />
              </div>
              <SubmitButton>Start</SubmitButton>
            </ActionForm>
            {session.role === 'admin' && (
              <p className="mt-4 text-sm text-muted">
                The questions come from{' '}
                <Link className={linkClass} href="/settings/discovery">
                  Settings &gt; Discovery questions
                </Link>
                .
              </p>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
