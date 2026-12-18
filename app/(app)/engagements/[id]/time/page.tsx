import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Checkbox, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { creditsForMinutes, formatMinutes, roundToUnit } from '@/lib/credits';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { userOptions } from '@/lib/data/options';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { deleteTimeEntry, logTime } from './actions';
import { EngagementTabs } from '@/components/RecordTabs';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ logged?: string }>;
};

export const metadata = { title: 'Time · IronBridge HQ' };

export default async function EngagementTimePage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { logged } = await searchParams;
  const session = await requireSession(`/engagements/${id}/time`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('engagement')
      .select(
        'id, ref, title, billing_mode, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name, credit_unit)',
      )
      .eq('id', id)
      .maybeSingle(),
    'engagement',
  );
  if (!e) notFound();
  const [f, users, tasksRes, timeRes] = await Promise.all([
    loadFramework(),
    userOptions(),
    supabase
      .from('programme_task')
      .select('id, name, stage_id, credits, sort_order')
      .eq('engagement_id', id)
      .order('sort_order'),
    supabase
      .from('time_entry')
      .select('id, task_id, user_id, work_date, minutes, note, billable')
      .eq('engagement_id', id)
      .order('work_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);
  const tasks = must(tasksRes, 'programme');
  const entries = must(timeRes, 'time');
  const who = new Map(users.map((u) => [u.value, u.label]));
  const taskOf = new Map(tasks.map((t) => [t.id, t]));
  const stageName = new Map(f.stages.map((s) => [s.id, s.name]));
  const c = f.credits;
  const chargeUnit = Number(e.organisation?.credit_unit ?? c.default_credit_unit);
  // What the client is charged for time: each billable entry rounded up to its charging unit.
  const timeCharged =
    Math.round(
      entries
        .filter((t) => t.billable)
        .reduce(
          (sum, t) => sum + roundToUnit((t.minutes / 60) * c.credits_per_hour, chargeUnit),
          0,
        ) * 10,
    ) / 10;
  const today = londonDate(new Date().toISOString());

  const totalMinutes = entries.reduce((s, t) => s + t.minutes, 0);
  const billableMinutes = entries.filter((t) => t.billable).reduce((s, t) => s + t.minutes, 0);
  const byStage = f.stages
    .map((s) => {
      const stageTasks = tasks.filter((t) => t.stage_id === s.id);
      const ids = new Set(stageTasks.map((t) => t.id));
      const minutes = entries
        .filter((t) => t.task_id && ids.has(t.task_id))
        .reduce((sum, t) => sum + t.minutes, 0);
      const allocated = stageTasks.reduce((sum, t) => sum + Number(t.credits), 0);
      return { s, minutes, allocated, spent: creditsForMinutes(minutes, c.credits_per_hour) };
    })
    .filter((r) => r.minutes > 0 || r.allocated > 0);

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
        title={`Time: ${e.title}`}
        eyebrow={
          e.organisation && (
            <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
              {e.organisation.name}
            </Link>
          )
        }
        actions={
          e.organisation && (
            <Link className={linkClass} href={`/organisations/${e.organisation.id}/credits`}>
              {c.credit_name} balance
            </Link>
          )
        }
      />
      <EngagementTabs id={id} current="time" />
      {logged && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Time logged.
        </p>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          ['Time logged', formatMinutes(totalMinutes)],
          ['Billable', formatMinutes(billableMinutes)],
          [
            'Credits basis',
            e.billing_mode === 'time'
              ? `Time charged: ${timeCharged} ${c.credit_name} (each entry rounded up to ${chargeUnit})`
              : label('fixed'),
          ],
        ].map(([k, v]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      {byStage.length > 0 && (
        <div className="mb-6">
          <Panel title="Time against each stage's allocation">
            <p className="mb-3 text-sm text-muted">
              For your eyes: the time logged, valued at {c.credits_per_hour} {c.credit_name} per
              hour, against what each stage was allocated.
              {e.billing_mode === 'fixed' &&
                ' On fixed engagements the client is charged the allocation, not the time.'}
            </p>
            <ul className="space-y-3">
              {byStage.map(({ s, minutes, allocated, spent }) => {
                const pct = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
                const over = spent > allocated;
                return (
                  <li key={s.id}>
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-medium">{s.name}</span>
                      <span className={over ? 'text-iron' : 'text-muted'}>
                        {formatMinutes(minutes)} = {spent} of {allocated} {c.credit_name}
                        {over ? ' (over)' : ''}
                      </span>
                    </div>
                    <progress
                      value={Math.min(pct, 100)}
                      max={100}
                      aria-label={`${s.name}: ${pct}% of allocation used`}
                      className={`mt-1 block h-2 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-paper ${
                        over
                          ? '[&::-moz-progress-bar]:bg-iron [&::-webkit-progress-value]:bg-iron'
                          : '[&::-moz-progress-bar]:bg-network [&::-webkit-progress-value]:bg-network'
                      }`}
                    />
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      )}

      {session.canWrite && (
        <div className="mb-6">
          <Panel title="Log time">
            <ActionForm action={logTime} className="max-w-2xl space-y-4">
              <input type="hidden" name="engagement_id" value={id} />
              <div className="grid gap-4 sm:grid-cols-3">
                <TextInput
                  name="work_date"
                  label="Date"
                  type="date"
                  defaultValue={today}
                  required
                />
                <TextInput name="duration" label="Time" hint="e.g. 1.5, 1:30, 45m or 2h" required />
                <Select
                  name="user_id"
                  label="Who"
                  defaultValue={session.userId}
                  options={users}
                  required
                />
              </div>
              <Select
                name="task_id"
                label="Task"
                blank="Not against a task"
                options={tasks.map((t) => ({
                  value: t.id,
                  label: `${t.stage_id ? `${stageName.get(t.stage_id) ?? ''}: ` : ''}${t.name}`,
                }))}
              />
              <TextInput name="note" label="What was done" />
              <Checkbox name="billable" label="Billable" defaultChecked />
              <SubmitButton>Log time</SubmitButton>
            </ActionForm>
          </Panel>
        </div>
      )}

      <Panel title="Time logged">
        {entries.length === 0 ? (
          <Empty>No time logged yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="text-left text-xs text-muted uppercase">
                <tr>
                  <th className="py-2 pr-2">Date</th>
                  <th className="py-2 pr-2">Who</th>
                  <th className="py-2 pr-2">Task</th>
                  <th className="py-2 pr-2">Time</th>
                  <th className="py-2 pr-2">Note</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-2 whitespace-nowrap">{formatPlainDate(t.work_date)}</td>
                    <td className="py-2 pr-2">{who.get(t.user_id) ?? ''}</td>
                    <td className="py-2 pr-2">
                      {t.task_id ? (taskOf.get(t.task_id)?.name ?? '') : ''}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">
                      {formatMinutes(t.minutes)}
                      {!t.billable && <span className="text-muted"> (not billable)</span>}
                    </td>
                    <td className="py-2 pr-2">{t.note}</td>
                    <td className="py-2 text-right">
                      {session.canWrite && (
                        <form action={deleteTimeEntry}>
                          <input type="hidden" name="id" value={t.id} />
                          <input type="hidden" name="engagement_id" value={id} />
                          <button
                            type="submit"
                            className="min-h-9 text-muted underline underline-offset-4"
                          >
                            Remove
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
