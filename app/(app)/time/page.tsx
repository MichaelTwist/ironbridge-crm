import Link from 'next/link';
import { Empty, fieldClass, linkClass, PageHeader, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { creditsForMinutes, formatMinutes } from '@/lib/credits';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { userOptions } from '@/lib/data/options';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatPlainDate, londonDate, weekStart } from '@/lib/time';

type Props = { searchParams: Promise<{ week?: string; client?: string }> };

export const metadata = { title: 'Time · IronBridge CRM' };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** All logged time for one week, across every engagement, with a client filter. */
export default async function TimePage({ searchParams }: Props) {
  await requireSession('/time');
  const params = await searchParams;
  const today = londonDate(new Date().toISOString());
  const from = weekStart(params.week && ISO.test(params.week) ? params.week : today);
  const to = addDays(from, 6);
  const client = params.client && isUuid(params.client) ? params.client : '';
  const supabase = await supabaseServer();

  const [f, users, orgsRes, engRes] = await Promise.all([
    loadFramework(),
    userOptions(),
    supabase.from('organisation').select('id, name').is('archived_at', null).order('name'),
    supabase.from('engagement').select('id, ref, title, organisation_id'),
  ]);
  const orgs = must(orgsRes, 'organisations');
  const engagements = must(engRes, 'engagements');
  const engagementOf = new Map(engagements.map((e) => [e.id, e]));
  const orgName = new Map(orgs.map((o) => [o.id, o.name]));
  const who = new Map(users.map((u) => [u.value, u.label]));

  let query = supabase
    .from('time_entry')
    .select('id, engagement_id, task_id, user_id, work_date, minutes, note, billable')
    .gte('work_date', from)
    .lte('work_date', to)
    .order('work_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (client) {
    const ids = engagements.filter((e) => e.organisation_id === client).map((e) => e.id);
    query = query.in('engagement_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  }
  const entries = must(await query, 'time');
  const taskIds = [...new Set(entries.map((t) => t.task_id).filter((v): v is string => !!v))];
  const tasks = taskIds.length
    ? must(await supabase.from('programme_task').select('id, name').in('id', taskIds), 'tasks')
    : [];
  const taskName = new Map(tasks.map((t) => [t.id, t.name]));

  const total = entries.reduce((s, t) => s + t.minutes, 0);
  const billable = entries.filter((t) => t.billable).reduce((s, t) => s + t.minutes, 0);
  const unit = f.credits.credit_name;
  const weekLink = (w: string) =>
    `/time?week=${w}${client ? `&client=${encodeURIComponent(client)}` : ''}`;

  return (
    <>
      <PageHeader title="Time" eyebrow={`Week of ${formatPlainDate(from)}`} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Link className={quietButton} href={weekLink(addDays(from, -7))}>
          Previous week
        </Link>
        <Link className={quietButton} href={weekLink(weekStart(today))}>
          This week
        </Link>
        <Link className={quietButton} href={weekLink(addDays(from, 7))}>
          Next week
        </Link>
        <form className="flex flex-wrap items-end gap-2" action="/time">
          <input type="hidden" name="week" value={from} />
          <div>
            <label htmlFor="client" className="block text-sm font-medium">
              Client
            </label>
            <select id="client" name="client" defaultValue={client} className={fieldClass}>
              <option value="">All clients</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={quietButton}>
            Filter
          </button>
        </form>
      </div>
      <p className="mb-4 text-sm text-muted">
        {formatMinutes(total)} logged, {formatMinutes(billable)} billable (
        {creditsForMinutes(billable, f.credits.credits_per_hour)} {unit} at the time rate). Log time
        from an engagement&apos;s Time tab.
      </p>
      <div className="overflow-x-auto rounded-panel border border-line bg-surface">
        {entries.length === 0 ? (
          <Empty>No time logged this week.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Engagement</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Who</th>
                <th className="px-4 py-3 text-right">Time</th>
                <th className="px-4 py-3">Billable</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((t) => {
                const e = engagementOf.get(t.engagement_id);
                return (
                  <tr key={t.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap">{formatPlainDate(t.work_date)}</td>
                    <td className="px-4 py-3">
                      {e ? (
                        <Link className={linkClass} href={`/engagements/${e.id}/time`}>
                          {e.ref} {e.title}
                        </Link>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {(e?.organisation_id && orgName.get(e.organisation_id)) || '–'}
                    </td>
                    <td className="px-4 py-3">
                      {(t.task_id && taskName.get(t.task_id)) || t.note || '–'}
                    </td>
                    <td className="px-4 py-3">{who.get(t.user_id) ?? '–'}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {formatMinutes(t.minutes)}
                    </td>
                    <td className="px-4 py-3">{t.billable ? 'Yes' : 'No'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
