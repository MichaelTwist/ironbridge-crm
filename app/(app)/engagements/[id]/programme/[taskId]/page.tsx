import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DocumentsPanel } from '@/components/DocumentsPanel';
import { ActivityPanel, NotesPanel } from '@/components/RecordPanels';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import { dangerButton, linkClass, PageHeader, Panel } from '@/components/ui';
import { isUuid, must } from '@/lib/data/db';
import { userOptions } from '@/lib/data/options';
import { loadFramework } from '@/lib/data/framework';
import { loadProgramme } from '@/lib/data/programme';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate } from '@/lib/time';
import { deleteProgrammeTask } from '../actions';
import { TaskForm } from '../TaskForm';

type Props = { params: Promise<{ id: string; taskId: string }> };

export const metadata = { title: 'Task · IronBridge HQ' };

export default async function TaskPage({ params }: Props) {
  const { id, taskId } = await params;
  if (!isUuid(id) || !isUuid(taskId)) notFound();
  const session = await requireSession(`/engagements/${id}/programme/${taskId}`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('engagement')
      .select('id, ref, title, start_date')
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
  const task = p.tasks.find((t) => t.id === taskId);
  if (!task) redirect(`/engagements/${id}/programme`);
  const s = p.schedule?.tasks.get(taskId);
  const owners = session.canWrite ? await userOptions() : [];

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/engagements">
          Engagements
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/engagements/${id}`}>
          {e.ref}
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/engagements/${id}/programme`}>
          Programme
        </Link>
      </nav>
      <PageHeader
        title={task.name}
        eyebrow={
          s &&
          `${formatPlainDate(s.start)}${task.duration_days > 0 ? ` to ${formatPlainDate(s.finish)}` : ' (milestone)'} · ${
            s.critical ? 'critical' : `${s.floatDays} working days float`
          }`
        }
        actions={
          session.canWrite && (
            <form action={deleteProgrammeTask}>
              <input type="hidden" name="id" value={taskId} />
              <input type="hidden" name="engagement_id" value={id} />
              <button type="submit" className={dangerButton}>
                Delete task
              </button>
            </form>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <div id="notes" className="scroll-mt-40">
            <NotesPanel
              target="programme_task"
              recordId={taskId}
              canWrite={session.canWrite}
              backPath={`/engagements/${id}/programme/${taskId}`}
              intro="Context for this item: decisions, findings, what the client said. Rivet reads these when you ask about this engagement."
            />
          </div>
          <div id="documents" className="scroll-mt-40">
            <DocumentsPanel
              engagementId={id}
              taskId={taskId}
              canWrite={session.canWrite && canWriteIn(session, 'delivery')}
            />
          </div>
          {session.canWrite ? (
            <Panel>
              <TaskForm
                stages={stageOptions}
                creditName={framework.credits.credit_name}
                engagementId={id}
                task={task}
                others={p.tasks
                  .map((t, i) => ({ id: t.id, name: t.name, number: i + 1 }))
                  .filter((t) => t.id !== taskId)}
                follows={p.links
                  .filter((l) => l.successor_id === taskId)
                  .map((l) => l.predecessor_id)}
                owners={owners}
              />
            </Panel>
          ) : (
            <Panel>
              <p>{task.notes ?? 'No notes.'}</p>
            </Panel>
          )}
        </div>
        <ActivityPanel entityType="programme_task" entityId={taskId} />
      </div>
    </>
  );
}
