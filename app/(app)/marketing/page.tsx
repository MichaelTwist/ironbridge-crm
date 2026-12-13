import Link from 'next/link';
import { ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { isLate, planProgress } from '@/lib/marketing-plan';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatPlainDate, londonDate } from '@/lib/time';
import { CampaignsNav } from '../campaigns/CampaignsNav';
import { ITEM_SELECT, ItemList, ProgressBar, type ListItem } from './ItemList';

export const metadata = { title: 'Marketing · IronBridge CRM' };

export default async function MarketingPage() {
  const session = await requireSession('/marketing');
  const today = londonDate(new Date().toISOString());
  const supabase = await supabaseServer();
  const plans = must(
    await supabase
      .from('marketing_plan')
      .select(
        'id, name, summary, starts_on, ends_on, items:marketing_item(status, due_on, start_on)',
      )
      .is('archived_at', null)
      .order('starts_on', { ascending: true, nullsFirst: false }),
    'plans',
  );
  const soon = must(
    await supabase
      .from('marketing_item')
      .select(
        `${ITEM_SELECT}, plan:marketing_plan!marketing_item_tenant_id_plan_id_fkey(id, name, archived_at)`,
      )
      .not('status', 'in', '(done,dropped)')
      .lte('due_on', addDays(today, 13))
      .order('due_on')
      .limit(200),
    'activities',
  ).filter((i) => !i.plan?.archived_at) as unknown as ListItem[];
  const late = soon.filter((i) => isLate(i, today));
  const upcoming = soon.filter((i) => !isLate(i, today));

  return (
    <>
      <CampaignsNav current="plan" />
      <PageHeader
        title="Marketing"
        eyebrow="The plan and schedule, campaigns and mailing lists"
        actions={session.canWrite && <ButtonLink href="/marketing/plans/new">New plan</ButtonLink>}
      />
      {plans.length === 0 ? (
        <Panel>
          <Empty>
            No marketing plan yet. Create one, then load its activities from a CSV file or add them
            one by one.
          </Empty>
        </Panel>
      ) : (
        <div className="mb-6 grid gap-4 md:grid-cols-2">
          {plans.map((p) => {
            const g = planProgress(p.items, today);
            return (
              <Link
                key={p.id}
                href={`/marketing/plans/${p.id}`}
                className="block rounded-panel border border-line bg-surface p-5 hover:border-muted"
              >
                <p className="font-display text-lg font-semibold text-network">{p.name}</p>
                {(p.starts_on || p.ends_on) && (
                  <p className="text-sm text-muted">
                    {p.starts_on && formatPlainDate(p.starts_on)}
                    {p.ends_on && ` to ${formatPlainDate(p.ends_on)}`}
                  </p>
                )}
                <ProgressBar percent={g.percent} />
                <p className="mt-2 text-sm">
                  {g.done} of {g.total} done ({g.percent}%)
                  {g.late > 0 && <span className="text-iron"> · {g.late} late</span>}
                  {g.blocked > 0 && <span className="text-amber"> · {g.blocked} blocked</span>}
                </p>
              </Link>
            );
          })}
        </div>
      )}
      {late.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 font-display text-lg font-semibold text-iron">Late</h2>
          <ItemList items={late} today={today} canWrite={session.canWrite} back="/marketing" />
        </section>
      )}
      <section>
        <h2 className="mb-3 font-display text-lg font-semibold">Due in the next two weeks</h2>
        {upcoming.length === 0 ? (
          <Panel>
            <Empty>Nothing due in the next two weeks.</Empty>
          </Panel>
        ) : (
          <ItemList items={upcoming} today={today} canWrite={session.canWrite} back="/marketing" />
        )}
      </section>
      <p className="mt-6 text-sm">
        <Link className={linkClass} href="/campaigns">
          Campaigns
        </Link>{' '}
        send email to your mailing lists and track who opens, clicks and replies.
      </p>
    </>
  );
}
