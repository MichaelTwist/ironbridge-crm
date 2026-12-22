import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Gantt } from '@/components/Gantt';
import { Badge, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { userOptions } from '@/lib/data/options';
import { loadFramework } from '@/lib/data/framework';
import { loadProgramme } from '@/lib/data/programme';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { setTaskProgress } from './actions';
import { TaskForm } from './TaskForm';
import { EngagementTabs } from '@/components/RecordTabs';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Programme · IronBridge HQ' };

export default async function ProgrammePage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/engagements/${id}/programme`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('engagement')
      .select(
        'id, ref, title, start_date, end_date, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name)',
      )
      .eq('id', id)
      .maybeSingle(),
    'engagement',
  );
  if (!e) notFound();
  const [p, framework] = await Promise.all([loadProgramme(id, e.start_date), loadFramework()]);
  const stageOptions = framework.stages.map((s) => ({
    value: s.id,
    label: `${s.position}. ${s.name}`,
  }));
  const owners = await userOptions();
  // How many notes each plan item has, for the "Notes" link beside it.
  const taskNotes = p.tasks.length
    ? must(
        await supabase
          .from('note')
          .select('programme_task_id')
          .in(
            'programme_task_id',
            p.tasks.map((t) => t.id),
          ),
        'plan item notes',
      )
    : [];
  const taskDocs = p.tasks.length
    ? must(
        await supabase
          .from('plan_document')
          .select('programme_task_id')
          .in(
            'programme_task_id',
            p.tasks.map((t) => t.id),
          ),
        'plan item documents',
      )
    : [];
  const docCount = new Map<string, number>();
  for (const d of taskDocs)
    docCount.set(d.programme_task_id, (docCount.get(d.programme_task_id) ?? 0) + 1);
  const noteCount = new Map<string, number>();
  for (const n of taskNotes)
    if (n.programme_task_id)
      noteCount.set(n.programme_task_id, (noteCount.get(n.programme_task_id) ?? 0) + 1);
  const ownerName = new Map(owners.map((o) => [o.value, o.label]));
  const number = new Map(p.tasks.map((t, i) => [t.id, i + 1]));
  const followsOf = (taskId: string) =>
    p.links.filter((l) => l.successor_id === taskId).map((l) => l.predecessor_id);
  const today = londonDate(new Date().toISOString());
  const late = p.schedule && e.end_date && p.schedule.finish && p.schedule.finish > e.end_date;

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
        actions={
          <Link className={linkClass} href={`/engagements/${id}/framework`}>
            {framework.name} stages and gates
          </Link>
        }
        title={`Programme: ${e.title}`}
        eyebrow={
          e.organisation && (
            <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
              {e.organisation.name}
            </Link>
          )
        }
      />
      <EngagementTabs id={id} current="programme" />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ['Starts', formatPlainDate(p.start)],
          [
            'Forecast finish',
            p.schedule?.finish ? formatPlainDate(p.schedule.finish) : 'Not planned',
          ],
          ['Agreed end', e.end_date ? formatPlainDate(e.end_date) : 'Not set'],
          ['Progress', `${p.percent}%`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-xl font-semibold">{v}</p>
          </div>
        ))}
      </div>
      {late && (
        <p role="status" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          The forecast finish is after the agreed end date. Look at the red (critical) tasks.
        </p>
      )}
      {p.error && (
        <p role="alert" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {p.error}. Edit one of the tasks to remove the loop.
        </p>
      )}

      {p.tasks.length === 0 ? (
        <div className="mb-6 rounded-panel border border-line bg-surface">
          <Empty>
            No programme yet. Add the first task below, or{' '}
            <Link className={linkClass} href={`/engagements/${id}/framework`}>
              apply {framework.name}
            </Link>{' '}
            to add the standard stages.
          </Empty>
        </div>
      ) : (
        p.schedule && (
          <div className="mb-6 space-y-6">
            <Gantt
              tasks={p.tasks}
              links={p.links}
              schedule={p.schedule}
              today={today}
              nonWorking={p.nonWorking}
              hrefFor={(t) => `/engagements/${id}/programme/${t}`}
              drag={session.canWrite ? { engagementId: id } : undefined}
              stageOf={
                framework.stages.length
                  ? (taskId) => {
                      const sid = p.tasks.find((t) => t.id === taskId)?.stage_id;
                      return framework.stages.find((s) => s.id === sid) ?? null;
                    }
                  : undefined
              }
            />
            <p className="text-sm text-muted">
              Red bars are critical: any delay moves the finish date. Blue bars have spare time
              (float). Weekends and bank holidays are shaded.
            </p>
            <Panel title="Tasks">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] text-sm">
                  <thead className="text-left text-xs text-muted uppercase">
                    <tr>
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Task</th>
                      <th className="py-2 pr-2">Stage</th>
                      <th className="py-2 pr-2">Days</th>
                      <th className="py-2 pr-2">{framework.credits.credit_name}</th>
                      <th className="py-2 pr-2">Start</th>
                      <th className="py-2 pr-2">Finish</th>
                      <th className="py-2 pr-2">Float</th>
                      <th className="py-2 pr-2">After</th>
                      <th className="py-2 pr-2">Owner</th>
                      <th className="py-2">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {p.tasks.map((t) => {
                      const s = p.schedule!.tasks.get(t.id)!;
                      return (
                        <tr key={t.id}>
                          <td className="py-2 pr-2 text-muted tabular-nums">{number.get(t.id)}</td>
                          <td className="py-2 pr-2">
                            <Link
                              className={`${linkClass} font-medium`}
                              href={`/engagements/${id}/programme/${t.id}`}
                            >
                              {t.name}
                            </Link>{' '}
                            {t.gate_item_id ? (
                              <Badge tone="other">Checklist</Badge>
                            ) : (
                              t.duration_days === 0 && <Badge tone="proposed">Milestone</Badge>
                            )}{' '}
                            {s.critical && <Badge tone="deadline">Critical</Badge>}
                            {(noteCount.get(t.id) || session.canWrite) && (
                              <Link
                                className="ml-1 text-xs text-network underline underline-offset-4"
                                href={`/engagements/${id}/programme/${t.id}#notes`}
                                aria-label={`Notes on ${t.name}`}
                              >
                                {noteCount.get(t.id)
                                  ? `${noteCount.get(t.id)} note${noteCount.get(t.id) === 1 ? '' : 's'}`
                                  : 'Add note'}
                              </Link>
                            )}
                            {docCount.get(t.id) ? (
                              <Link
                                className="ml-1 text-xs text-network underline underline-offset-4"
                                href={`/engagements/${id}/programme/${t.id}#documents`}
                                aria-label={`Documents on ${t.name}`}
                              >
                                {`${docCount.get(t.id)} document${docCount.get(t.id) === 1 ? '' : 's'}`}
                              </Link>
                            ) : null}
                          </td>
                          <td className="py-2 pr-2">
                            {framework.stages.find((st) => st.id === t.stage_id)?.name ?? ''}
                          </td>
                          <td className="py-2 pr-2 tabular-nums">{t.duration_days}</td>
                          <td className="py-2 pr-2 tabular-nums">{t.credits || ''}</td>
                          <td className="py-2 pr-2 whitespace-nowrap">
                            {formatPlainDate(s.start)}
                          </td>
                          <td className="py-2 pr-2 whitespace-nowrap">
                            {formatPlainDate(s.finish)}
                          </td>
                          <td className="py-2 pr-2 tabular-nums">{s.floatDays}d</td>
                          <td className="py-2 pr-2 tabular-nums">
                            {followsOf(t.id)
                              .map((f) => number.get(f))
                              .sort((a, b) => a! - b!)
                              .join(', ')}
                          </td>
                          <td className="py-2 pr-2">
                            {t.owner_id ? ownerName.get(t.owner_id) : ''}
                          </td>
                          <td className="py-2">
                            {session.canWrite ? (
                              <form action={setTaskProgress} className="flex items-center gap-1">
                                <input type="hidden" name="id" value={t.id} />
                                <input type="hidden" name="engagement_id" value={id} />
                                <label className="sr-only" htmlFor={`pct-${t.id}`}>
                                  Progress for {t.name}
                                </label>
                                <select
                                  id={`pct-${t.id}`}
                                  name="percent_complete"
                                  defaultValue={String(Math.round(t.percent_complete / 10) * 10)}
                                  className="min-h-9 rounded-tile border border-line bg-surface px-1"
                                >
                                  {Array.from({ length: 11 }, (_, i) => i * 10).map((v) => (
                                    <option key={v} value={v}>
                                      {v}%
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="submit"
                                  className="min-h-9 px-1 text-network underline underline-offset-4"
                                >
                                  Set
                                </button>
                              </form>
                            ) : (
                              `${t.percent_complete}%`
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        )
      )}

      {session.canWrite && (
        <Panel title="Add a task or milestone">
          <TaskForm
            stages={stageOptions}
            creditName={framework.credits.credit_name}
            engagementId={id}
            others={p.tasks.map((t) => ({ id: t.id, name: t.name, number: number.get(t.id)! }))}
            follows={p.tasks.length ? [p.tasks[p.tasks.length - 1]!.id] : []}
            owners={owners}
          />
        </Panel>
      )}
      <p className="mt-4 text-sm text-muted">
        Working days are Monday to Friday, less bank holidays
        {session.role === 'admin' && (
          <>
            {' '}
            (change them in{' '}
            <Link className={linkClass} href="/settings">
              Settings
            </Link>
            )
          </>
        )}
        . The programme starts on the engagement&apos;s start date.
      </p>
    </>
  );
}
