import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Checkbox, SubmitButton, TextInput } from '@/components/ActionForm';
import { Badge, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadFramework } from '@/lib/data/framework';
import { acronym } from '@/lib/framework';
import { addFrameworkStage, moveFrameworkStage, saveFrameworkName } from './actions';

export const metadata = { title: 'Framework · Settings · IronBridge CRM' };

export default async function FrameworkSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const session = await requireSession('/settings/framework');
  if (session.role !== 'admin') redirect('/home');
  const { saved } = await searchParams;
  const f = await loadFramework();
  const count = (stageId: string) => ({
    gates: f.gateItems.filter((g) => g.stage_id === stageId).length,
    tasks: f.templates.filter((t) => t.stage_id === stageId).length,
  });

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/settings">
          Settings
        </Link>
      </nav>
      <PageHeader title="Delivery framework" />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Saved.
        </p>
      )}
      <p className="mb-6 max-w-2xl text-sm text-muted">
        Every client job follows these stages. Each stage ends with a gate checklist, and its
        standard tasks are added to an engagement&apos;s Gantt chart when you apply the framework.
        Rename anything here at any time; engagements keep the ticks they already have.
      </p>
      <div className="space-y-6">
        <Panel title="Name">
          <ActionForm
            action={saveFrameworkName}
            className="grid max-w-2xl gap-4 sm:grid-cols-[2fr_auto] sm:items-end"
          >
            <TextInput
              name="framework_name"
              label="Framework name"
              defaultValue={f.name}
              required
              hint={`The stage initials spell ${acronym(f.stages) || 'nothing yet'}`}
            />
            <SubmitButton>Save name</SubmitButton>
          </ActionForm>
        </Panel>
        <Panel title="Stages">
          <ol className="divide-y divide-line">
            {f.stages.map((s, i) => {
              const c = count(s.id);
              return (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="max-w-2xl">
                    <p className="font-semibold">
                      {i + 1}.{' '}
                      <Link className={linkClass} href={`/settings/framework/${s.id}`}>
                        {s.name}
                      </Link>{' '}
                      {s.starts_with_previous && i > 0 && (
                        <Badge tone="proposed">Runs alongside the stage before</Badge>
                      )}
                    </p>
                    {s.summary && <p className="text-sm text-muted">{s.summary}</p>}
                    <p className="text-xs text-muted">
                      {c.gates} gate {c.gates === 1 ? 'item' : 'items'} · {c.tasks} standard{' '}
                      {c.tasks === 1 ? 'task' : 'tasks'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <Link className={linkClass} href={`/settings/framework/${s.id}`}>
                      Edit
                    </Link>
                    {i > 0 && (
                      <form action={moveFrameworkStage}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="direction" value="up" />
                        <button
                          type="submit"
                          className="min-h-9 text-muted underline underline-offset-4"
                        >
                          Move up
                        </button>
                      </form>
                    )}
                    {i < f.stages.length - 1 && (
                      <form action={moveFrameworkStage}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="direction" value="down" />
                        <button
                          type="submit"
                          className="min-h-9 text-muted underline underline-offset-4"
                        >
                          Move down
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </Panel>
        <Panel title="Add a stage">
          <ActionForm action={addFrameworkStage} className="max-w-2xl space-y-4">
            <TextInput name="name" label="Stage name" required />
            <TextInput name="summary" label="What happens in this stage" />
            <Checkbox
              name="starts_with_previous"
              label="Runs alongside the stage before it"
              hint="Its tasks start at the same time as the previous stage's, not after its gate."
            />
            <SubmitButton>Add stage</SubmitButton>
          </ActionForm>
          {f.stages.length > 0 && (
            <p className="mt-4 text-xs text-muted">
              To remove a stage, open it and use Remove at the bottom.
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}
