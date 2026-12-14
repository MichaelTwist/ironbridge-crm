import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MarketingTimeline } from '@/components/MarketingTimeline';
import { ButtonLink, Empty, fieldClass, PageHeader, Panel, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { ITEM_KINDS, ITEM_STATUSES, planProgress } from '@/lib/marketing-plan';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { CampaignsNav } from '../../../campaigns/CampaignsNav';
import { setPlanArchived } from '../../actions';
import { ITEM_SELECT, ItemList, ProgressBar, type ListItem } from '../../ItemList';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

export default async function PlanPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/marketing/plans/${id}`);
  const sp = await searchParams;
  const view = one(sp.view) === 'list' ? 'list' : 'timeline';
  const ws = one(sp.workstream);
  const status = (ITEM_STATUSES as readonly string[]).includes(one(sp.status))
    ? one(sp.status)
    : '';
  const kind = (ITEM_KINDS as readonly string[]).includes(one(sp.kind)) ? one(sp.kind) : '';
  const loaded = /^\d+-\d+$/.test(one(sp.loaded)) ? one(sp.loaded).split('-') : null;
  const today = londonDate(new Date().toISOString());

  const supabase = await supabaseServer();
  const plan = must(
    await supabase.from('marketing_plan').select('*').eq('id', id).maybeSingle(),
    'plan',
  );
  if (!plan) notFound();
  const all = must(
    await supabase
      .from('marketing_item')
      .select(ITEM_SELECT)
      .eq('plan_id', id)
      .order('due_on', { ascending: true, nullsFirst: false })
      .order('ref')
      .limit(2000),
    'activities',
  ) as unknown as ListItem[];
  const progress = planProgress(all, today);
  const workstreams = [...new Set(all.map((i) => i.workstream ?? 'Other'))].sort();
  const items = all.filter(
    (i) =>
      (!ws || (i.workstream ?? 'Other') === ws) &&
      (!status || i.status === status) &&
      (!kind || i.kind === kind),
  );
  const groups = new Map<string, ListItem[]>();
  for (const i of items) {
    const k = i.workstream ?? 'Other';
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  const back = `/marketing/plans/${id}`;
  const qs = (v: string) => {
    const q = new URLSearchParams();
    q.set('view', v);
    if (ws) q.set('workstream', ws);
    if (status) q.set('status', status);
    if (kind) q.set('kind', kind);
    return `?${q.toString()}`;
  };

  return (
    <>
      <CampaignsNav current="plan" />
      <PageHeader
        title={plan.name}
        eyebrow={
          plan.starts_on || plan.ends_on
            ? `${plan.starts_on ? formatPlainDate(plan.starts_on) : ''}${plan.ends_on ? ` to ${formatPlainDate(plan.ends_on)}` : ''}`
            : 'Marketing plan'
        }
        actions={
          session.canWrite && (
            <>
              <ButtonLink href={`/marketing/items/new?plan=${id}`}>Add activity</ButtonLink>
              <ButtonLink href={`/marketing/plans/${id}/import`} quiet>
                Load from CSV
              </ButtonLink>
              <ButtonLink href={`/marketing/plans/${id}/edit`} quiet>
                Edit
              </ButtonLink>
              <form action={setPlanArchived}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="archive" value={plan.archived_at ? 'false' : 'true'} />
                <button type="submit" className={quietButton}>
                  {plan.archived_at ? 'Restore' : 'Archive'}
                </button>
              </form>
            </>
          )
        }
      />
      {loaded && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Loaded: {loaded[0]} new, {loaded[1]} updated.
        </p>
      )}
      <div className="mb-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel>
          {plan.summary ? (
            <p className="text-sm whitespace-pre-line">{plan.summary}</p>
          ) : (
            <p className="text-sm text-muted">No summary yet.</p>
          )}
        </Panel>
        <Panel>
          <p className="text-sm">
            <span className="font-display text-2xl font-semibold">{progress.percent}%</span> done ·{' '}
            {progress.done} of {progress.total}
          </p>
          <ProgressBar percent={progress.percent} />
          <p className="mt-2 text-sm">
            {progress.late > 0 ? (
              <span className="text-iron">{progress.late} late</span>
            ) : (
              'Nothing late'
            )}
            {progress.blocked > 0 && (
              <span className="text-amber"> · {progress.blocked} blocked</span>
            )}
          </p>
        </Panel>
      </div>

      <form className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value={view} />
        <div>
          <label htmlFor="workstream" className="text-sm font-medium">
            Workstream
          </label>
          <select id="workstream" name="workstream" defaultValue={ws} className={fieldClass}>
            <option value="">All</option>
            {workstreams.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="kind" className="text-sm font-medium">
            Type
          </label>
          <select id="kind" name="kind" defaultValue={kind} className={fieldClass}>
            <option value="">All</option>
            {ITEM_KINDS.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="status" className="text-sm font-medium">
            Status
          </label>
          <select id="status" name="status" defaultValue={status} className={fieldClass}>
            <option value="">All</option>
            {ITEM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={quietButton}>
          Show
        </button>
        <span className="ml-auto flex gap-2" role="group" aria-label="View">
          {(['timeline', 'list'] as const).map((v) => (
            <Link
              key={v}
              href={qs(v)}
              aria-current={view === v ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium ${
                view === v ? 'bg-network-soft text-network' : 'text-charcoal hover:bg-paper'
              }`}
            >
              {v === 'timeline' ? 'Timeline' : 'List'}
            </Link>
          ))}
        </span>
      </form>

      {items.length === 0 ? (
        <Panel>
          <Empty>
            {all.length
              ? 'Nothing matches these filters.'
              : 'No activities yet. Add one, or load the plan from a CSV file.'}
          </Empty>
        </Panel>
      ) : view === 'timeline' ? (
        <>
          <MarketingTimeline items={items} today={today} />
          <p className="mt-2 text-xs text-muted">
            Blue: planned or in progress. Green: done. Red: late. Amber: blocked. Diamonds are
            milestones; the red line is today. Undated activities are in the list view.
          </p>
        </>
      ) : (
        <div className="space-y-6">
          {[...groups].map(([name, list]) => (
            <section key={name}>
              <h2 className="mb-2 font-display text-lg font-semibold">{name}</h2>
              <ItemList
                items={list}
                today={today}
                canWrite={session.canWrite}
                back={back}
                showWorkstream={false}
              />
            </section>
          ))}
        </div>
      )}
    </>
  );
}
