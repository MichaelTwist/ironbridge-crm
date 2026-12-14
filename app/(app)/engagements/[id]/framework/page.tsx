import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Empty, linkClass, PageHeader, Panel, primaryButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { formatMinutes, stageBurn } from '@/lib/credits';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework, loadGateChecks } from '@/lib/data/framework';
import { userOptions } from '@/lib/data/options';
import { loadProgramme } from '@/lib/data/programme';
import { stageStatus, type StageStatus } from '@/lib/framework';
import { weightedPercent } from '@/lib/programme';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { applyFramework, setGateCheck } from './actions';
import { EngagementTabs } from '@/components/RecordTabs';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ applied?: string; error?: string }>;
};

export const metadata = { title: 'Framework · IronBridge HQ' };

const STATUS: Record<StageStatus, { tone: string; text: string }> = {
  not_started: { tone: 'none', text: 'Not started' },
  in_progress: { tone: 'active', text: 'In progress' },
  gate_passed: { tone: 'green', text: 'Gate passed' },
};

export default async function EngagementFrameworkPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { applied, error } = await searchParams;
  const session = await requireSession(`/engagements/${id}/framework`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('engagement')
      .select(
        'id, ref, title, start_date, folder_url, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name, folder_url)',
      )
      .eq('id', id)
      .maybeSingle(),
    'engagement',
  );
  if (!e) notFound();
  const [f, checks, programme, users, timeRes, signRes] = await Promise.all([
    loadFramework(),
    loadGateChecks(id),
    loadProgramme(id, e.start_date),
    userOptions(),
    supabase.from('time_entry').select('task_id, minutes').eq('engagement_id', id),
    supabase
      .from('gate_signoff')
      .select('stage_id, kind, signed_name, note, created_at')
      .eq('engagement_id', id)
      .order('seq'),
  ]);
  // The client's latest word on each stage, from the portal.
  const clientSignoff = new Map<
    string,
    { kind: string; signed_name: string; note: string | null; created_at: string }
  >();
  for (const x of must(signRes, 'sign-offs')) clientSignoff.set(x.stage_id, x);
  const minutesOf = new Map<string, number>();
  for (const t of must(timeRes, 'time'))
    if (t.task_id) minutesOf.set(t.task_id, (minutesOf.get(t.task_id) ?? 0) + t.minutes);
  const who = new Map(users.map((u) => [u.value, u.label]));
  const today = londonDate(new Date().toISOString());
  const tickOf = new Map(checks.filter((c) => c.gate_item_id).map((c) => [c.gate_item_id!, c]));
  const stageIds = new Set(f.stages.map((s) => s.id));
  const orphanTicks = checks.filter((c) => !c.gate_item_id);

  const board = f.stages.map((s) => {
    const tasks = programme.tasks.filter((t) => t.stage_id === s.id);
    const items = f.gateItems.filter((g) => g.stage_id === s.id);
    const ticked = items.filter((g) => tickOf.has(g.id)).length;
    const finishes = programme.schedule
      ? tasks.flatMap((t) => programme.schedule!.tasks.get(t.id)?.finish ?? [])
      : [];
    const due = finishes.sort().at(-1) ?? null;
    const weight = tasks.reduce((sum, t) => sum + t.credits, 0);
    const minutes = tasks.reduce((sum, t) => sum + (minutesOf.get(t.id) ?? 0), 0);
    return {
      s,
      weight,
      minutes,
      burn: stageBurn(weight, minutes, f.credits.credits_per_hour),
      tasks,
      items,
      ticked,
      due,
      percent: weightedPercent(
        tasks.map((t) => ({ durationDays: t.duration_days, percent: t.percent_complete })),
      ),
      status: stageStatus({
        gateItems: items.length,
        ticked,
        taskPercents: tasks.map((t) => t.percent_complete),
      }),
    };
  });
  // For a second round, start after the foundation: the stages after the last one that runs
  // alongside its predecessor (FORGE: Reimagine, Gauge and Embed).
  const folder = e.folder_url ?? e.organisation?.folder_url ?? null;
  const lastAlongside = f.stages.reduce((m, s, i) => (s.starts_with_previous ? i : m), -1);
  const unstaged = programme.tasks.filter((t) => !t.stage_id || !stageIds.has(t.stage_id));
  const hasStagedTasks = programme.tasks.length > unstaged.length;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/engagements">
          Engagements
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/engagements/${id}`}>
          {e.ref}
        </Link>
      </nav>
      <PageHeader
        title={`${f.name}: ${e.title}`}
        eyebrow={
          e.organisation && (
            <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
              {e.organisation.name}
            </Link>
          )
        }
        actions={
          <Link className={linkClass} href={`/engagements/${id}/programme`}>
            Open Gantt chart
          </Link>
        }
      />
      <EngagementTabs id={id} current="framework" />
      {applied && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          The stage tasks are on the Gantt chart. Adjust the durations there to suit this client.
        </p>
      )}

      {f.stages.length === 0 ? (
        <Panel>
          <Empty>
            The framework has no stages yet.
            {session.role === 'admin' && (
              <>
                {' '}
                <Link className={linkClass} href="/settings/framework">
                  Set it up in Settings
                </Link>
                .
              </>
            )}
          </Empty>
        </Panel>
      ) : (
        <ol className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {board.map(({ s, tasks, items, ticked, due, percent, status, weight, minutes, burn }) => (
            <li key={s.id} className="rounded-panel border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">
                  <span className="text-muted">{s.position}.</span> {s.name}
                </h2>
                <Badge tone={STATUS[status].tone}>{STATUS[status].text}</Badge>
              </div>
              {s.summary && <p className="mt-1 text-sm text-muted">{s.summary}</p>}
              {clientSignoff.get(s.id) && (
                <p
                  className={`mt-2 rounded-tile px-2 py-1 text-sm ${
                    clientSignoff.get(s.id)!.kind === 'sign'
                      ? 'bg-ok-soft text-ok'
                      : 'bg-amber-soft text-amber'
                  }`}
                >
                  {clientSignoff.get(s.id)!.kind === 'sign'
                    ? 'Client signed off'
                    : 'Client withdrew sign-off'}
                  : {clientSignoff.get(s.id)!.signed_name},{' '}
                  {formatPlainDate(londonDate(clientSignoff.get(s.id)!.created_at))}
                  {clientSignoff.get(s.id)!.note ? ` · "${clientSignoff.get(s.id)!.note}"` : ''}
                </p>
              )}
              <p className="mt-3 text-sm">
                {tasks.length
                  ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} · ${percent}% done`
                  : 'No tasks on the Gantt yet'}
                {due && (
                  <span className={due < today && status !== 'gate_passed' ? 'text-iron' : ''}>
                    {' '}
                    · gate due {formatPlainDate(due)}
                  </span>
                )}
              </p>
              {tasks.length > 0 && (
                <progress
                  value={percent}
                  max={100}
                  aria-label={`${s.name} progress`}
                  className="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-network [&::-webkit-progress-bar]:bg-paper [&::-webkit-progress-value]:bg-network"
                />
              )}
              {(weight > 0 || minutes > 0) && (
                <p className="mt-2 text-sm text-muted">
                  {Math.round(weight * 10) / 10} {f.credits.credit_name}
                  {minutes > 0 && (
                    <span className={burn.over ? 'text-iron' : ''}>
                      {' '}
                      · {formatMinutes(minutes)} logged ({burn.percent}% of the weight)
                    </span>
                  )}
                </p>
              )}
              {folder && (
                <p className="mt-2 text-sm">
                  <a className={linkClass} href={folder} target="_blank" rel="noopener noreferrer">
                    Files
                  </a>{' '}
                  <span className="text-muted">
                    (folder {String(s.position).padStart(2, '0')} {s.name})
                  </span>
                </p>
              )}
              <h3 className="mt-4 text-xs font-semibold tracking-wide text-muted uppercase">
                Gate checklist ({ticked} of {items.length})
              </h3>
              {items.length === 0 ? (
                <p className="text-sm text-muted">No checklist for this stage.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {items.map((g) => {
                    const tick = tickOf.get(g.id);
                    const by = tick?.created_by ? who.get(tick.created_by) : null;
                    return (
                      <li key={g.id} className="flex items-start gap-2 text-sm">
                        {session.canWrite ? (
                          <form action={setGateCheck}>
                            <input type="hidden" name="engagement_id" value={id} />
                            <input type="hidden" name="gate_item_id" value={g.id} />
                            <input type="hidden" name="tick" value={tick ? 'false' : 'true'} />
                            <button
                              type="submit"
                              aria-label={`${tick ? 'Untick' : 'Tick'}: ${g.body}`}
                              aria-pressed={Boolean(tick)}
                              className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border ${
                                tick
                                  ? 'border-network bg-network text-on-accent'
                                  : 'border-muted bg-surface'
                              }`}
                            >
                              {tick ? '✓' : ''}
                            </button>
                          </form>
                        ) : (
                          <span aria-hidden className="mt-0.5 w-5 shrink-0 text-center">
                            {tick ? '✓' : '○'}
                          </span>
                        )}
                        <span>
                          <span className={tick ? '' : 'text-charcoal'}>{g.body}</span>
                          {tick && (
                            <span className="block text-xs text-muted">
                              Ticked {formatPlainDate(londonDate(tick.created_at))}
                              {by ? ` by ${by}` : ''}
                            </span>
                          )}
                          {!session.canWrite && (
                            <span className="sr-only">{tick ? ' (done)' : ' (not done)'}</span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}

      {orphanTicks.length > 0 && (
        <div className="mb-6">
          <Panel title="Earlier ticks">
            <p className="mb-2 text-sm text-muted">
              Items ticked before the checklist was reworded or a stage was removed.
            </p>
            <ul className="space-y-1 text-sm">
              {orphanTicks.map((c) => (
                <li key={c.id}>
                  ✓ {c.body}{' '}
                  <span className="text-xs text-muted">
                    ({formatPlainDate(londonDate(c.created_at))})
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {session.canWrite && f.stages.length > 0 && (
        <Panel title={hasStagedTasks ? 'Add another round' : 'Apply the framework'}>
          <p className="mb-3 max-w-2xl text-sm text-muted">
            {hasStagedTasks
              ? 'Adds the chosen stages again after the current end of the programme, for the next process. Untick the stages you have already finished.'
              : "Adds each stage's standard tasks and a gate milestone to the Gantt chart, linked in order. You can change them afterwards."}
          </p>
          {error === 'choose' && (
            <p role="alert" className="mb-3 text-sm text-iron">
              Tick at least one stage.
            </p>
          )}
          <form action={applyFramework} className="space-y-3">
            <input type="hidden" name="engagement_id" value={id} />
            <fieldset>
              <legend className="sr-only">Stages to add</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {f.stages.map((s) => (
                  <label key={s.id} className="flex min-h-9 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="stage"
                      value={s.id}
                      defaultChecked={!hasStagedTasks || f.stages.indexOf(s) > lastAlongside}
                      className="size-4 accent-network"
                    />
                    {s.position}. {s.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <button type="submit" className={primaryButton}>
              {hasStagedTasks ? 'Add these stages' : `Apply ${f.name}`}
            </button>
          </form>
        </Panel>
      )}
    </>
  );
}
