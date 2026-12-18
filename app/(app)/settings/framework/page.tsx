import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Checkbox, SubmitButton, TextInput } from '@/components/ActionForm';
import { Badge, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadFramework } from '@/lib/data/framework';
import { supabaseServer } from '@/lib/supabase/server';
import { fieldClass, primaryButton } from '@/components/ui';
import { saveShortlistThreshold } from '@/app/(app)/maps/actions';
import { acronym } from '@/lib/framework';
import {
  addFrameworkStage,
  moveFrameworkStage,
  saveCreditSettings,
  saveFrameworkName,
} from './actions';

export const metadata = { title: 'Framework · Settings · IronBridge HQ' };

export default async function FrameworkSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const session = await requireSession('/settings/framework');
  if (session.role !== 'admin') redirect('/home');
  const { saved, error } = await searchParams;
  const f = await loadFramework();
  const { data: setting } = await (
    await supabaseServer()
  )
    .from('framework_setting')
    .select('map_shortlist_threshold')
    .maybeSingle();
  const threshold = setting?.map_shortlist_threshold ?? 14;
  const count = (stageId: string) => ({
    gates: f.gateItems.filter((g) => g.stage_id === stageId).length,
    tasks: f.templates.filter((t) => t.stage_id === stageId).length,
    credits:
      f.templates.filter((t) => t.stage_id === stageId).reduce((s, t) => s + t.credits, 0) +
      f.gateItems.filter((g) => g.stage_id === stageId).reduce((s, g) => s + g.credits, 0),
  });
  const cr = f.credits;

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
      {error && (
        <p role="alert" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {error}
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
                      {c.tasks === 1 ? 'task' : 'tasks'} · {Math.round(c.credits * 10) / 10}{' '}
                      {cr.credit_name} by default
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
        <section id="credits">
          <Panel title="Prepaid credits">
            <p className="mb-4 max-w-2xl text-sm text-muted">
              Clients buy credits up front. Fixed-price engagements draw each task&apos;s credits
              when the task starts; time-based engagements draw billable time at the hourly rate.
              Every charge is rounded up to the charging unit, so with 1 nothing is charged in part
              credits and the least charge is 1. A client can have its own unit on its{' '}
              {cr.credit_name} tab.
            </p>
            <ActionForm action={saveCreditSettings} className="max-w-2xl space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  name="credit_name"
                  label="What the credits are called"
                  defaultValue={cr.credit_name}
                  required
                  hint="Plural, e.g. Ingots"
                />
                <TextInput
                  name="credit_value_gbp"
                  label="Value of one credit (£)"
                  defaultValue={String(cr.credit_value_gbp)}
                  required
                />
                <TextInput
                  name="credits_per_hour"
                  label="Credits per hour of time"
                  defaultValue={String(cr.credits_per_hour)}
                  required
                />
                <TextInput
                  name="credit_expiry_months"
                  label="Purchases expire after (months)"
                  defaultValue={String(cr.credit_expiry_months)}
                  required
                />
                <TextInput
                  name="low_balance_percent"
                  label="Warn when the balance falls to (%)"
                  defaultValue={String(cr.low_balance_percent)}
                  required
                  hint="Of everything the client has bought"
                />
                <TextInput
                  name="default_credit_unit"
                  label="Charging unit"
                  defaultValue={String(cr.default_credit_unit)}
                  required
                  hint="Charges round up to this: 1 for whole credits, 0.5 for halves"
                />
              </div>
              <SubmitButton>Save credit settings</SubmitButton>
            </ActionForm>
          </Panel>
        </section>
        <Panel title="Process maps">
          <form
            action={saveShortlistThreshold}
            className="flex max-w-2xl flex-wrap items-end gap-4"
          >
            <label className="block text-sm font-medium">
              Automation shortlist score (4 to 20)
              <input
                type="number"
                name="map_shortlist_threshold"
                min={4}
                max={20}
                required
                defaultValue={threshold}
                className={`${fieldClass} mt-1 w-28`}
              />
            </label>
            <button type="submit" className={primaryButton}>
              Save
            </button>
          </form>
          <p className="mt-2 text-xs text-muted">
            A map step that scores this or more (out of 20) is shortlisted for automation.
          </p>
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
