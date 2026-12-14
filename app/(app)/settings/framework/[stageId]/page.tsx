import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActionForm, Checkbox, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { dangerButton, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { formatTemplateLines } from '@/lib/framework';
import { deleteFrameworkStage, saveFrameworkStage } from '../actions';
import { SettingsTabs } from '@/components/RecordTabs';

type Props = { params: Promise<{ stageId: string }> };

export const metadata = { title: 'Framework stage · Settings · IronBridge CRM' };

export default async function FrameworkStagePage({ params }: Props) {
  const { stageId } = await params;
  if (!isUuid(stageId)) notFound();
  const session = await requireSession(`/settings/framework/${stageId}`);
  if (session.role !== 'admin') redirect('/home');
  const f = await loadFramework();
  const stage = f.stages.find((s) => s.id === stageId);
  if (!stage) notFound();
  const gates = formatTemplateLines(
    f.gateItems
      .filter((g) => g.stage_id === stageId)
      .map((g) => ({ name: g.body, duration_days: g.duration_days, credits: g.credits })),
  );
  const tasks = formatTemplateLines(f.templates.filter((t) => t.stage_id === stageId));

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/settings">
          Settings
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href="/settings/framework">
          {f.name}
        </Link>
      </nav>
      <PageHeader title={`Stage ${stage.position}: ${stage.name}`} />
      <SettingsTabs current="framework" />
      <div className="space-y-6">
        <Panel>
          <ActionForm action={saveFrameworkStage} className="max-w-2xl space-y-4">
            <input type="hidden" name="id" value={stage.id} />
            <TextInput name="name" label="Stage name" defaultValue={stage.name} required />
            <TextInput
              name="summary"
              label="What happens in this stage"
              defaultValue={stage.summary}
            />
            <Checkbox
              name="starts_with_previous"
              label="Runs alongside the stage before it"
              defaultChecked={stage.starts_with_previous}
              hint="Its tasks start at the same time as the previous stage's, not after its gate."
            />
            <TextArea
              name="gates"
              label="Gate checklist"
              defaultValue={gates}
              hint={`One per line, as: item | working days | ${f.credits.credit_name.toLowerCase()}. Each item becomes a sub-task on the Gantt, and all must be done to pass the gate. Ticks already made stay when the wording is unchanged.`}
            />
            <TextArea
              name="tasks"
              label="Standard tasks"
              defaultValue={tasks}
              hint={`One per line, as: task name | working days | ${f.credits.credit_name.toLowerCase()}. The checklist sub-tasks follow the last one.`}
            />
            <SubmitButton>Save stage</SubmitButton>
          </ActionForm>
        </Panel>
        <Panel title="Remove this stage">
          <p className="mb-3 max-w-2xl text-sm text-muted">
            Tasks already in programmes stay, without a stage. Ticked gate items keep their wording
            in each engagement&apos;s record.
          </p>
          <form action={deleteFrameworkStage}>
            <input type="hidden" name="id" value={stage.id} />
            <button type="submit" className={dangerButton}>
              Remove {stage.name}
            </button>
          </form>
        </Panel>
      </div>
    </>
  );
}
