import Link from 'next/link';
import { Gauge, RagTile } from '@/components/charts';
import { ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { percent, rateRag } from '@/lib/dashboard';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { isLate, planProgress } from '@/lib/marketing-plan';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatPlainDate, londonDate } from '@/lib/time';
import { CampaignsNav } from '../campaigns/CampaignsNav';
import { ITEM_SELECT, ItemList, ProgressBar, type ListItem } from './ItemList';

export const metadata = { title: 'Marketing · IronBridge HQ' };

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
  const sent = must(
    await supabase
      .from('campaign_message')
      .select('first_opened_at, first_clicked_at, replied_at, unsubscribed_at')
      .gte('sent_at', `${addDays(today, -89)}T00:00:00Z`)
      .limit(10000),
    'campaign results',
  );
  const opened = sent.filter((m) => m.first_opened_at).length;
  const clicked = sent.filter((m) => m.first_clicked_at).length;
  const replied = sent.filter((m) => m.replied_at).length;
  const unsubscribed = sent.filter((m) => m.unsubscribed_at).length;
  const allItems = plans.flatMap((p) => p.items);
  const overall = planProgress(allItems, today);
  const openRate = percent(opened, sent.length);
  const clickRate = percent(clicked, sent.length);

  return (
    <>
      <CampaignsNav current="plan" />
      <PageHeader
        title="Marketing"
        eyebrow="The plan and schedule, campaigns and mailing lists"
        actions={session.canWrite && <ButtonLink href="/marketing/plans/new">New plan</ButtonLink>}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <RagTile
          title="Late activities"
          value={String(late.length)}
          note="Past their due date and not done"
          rag={late.length > 0 ? 'red' : 'green'}
          href="#late"
        />
        <RagTile
          title="Due in the next 2 weeks"
          value={String(upcoming.length)}
          note={`${overall.done} of ${overall.total} plan activities done`}
        />
        <RagTile
          title="Emails sent, 90 days"
          value={String(sent.length)}
          note={`${replied} replies, ${unsubscribed} unsubscribed`}
          href="/campaigns"
        />
        <RagTile
          title="Blocked activities"
          value={String(overall.blocked)}
          note="Waiting on something else first"
          rag={overall.blocked > 0 ? 'amber' : undefined}
        />
      </div>
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <Gauge
          percent={overall.total > 0 ? overall.percent : null}
          label="Plan complete"
          caption="Across every live plan"
          rag={overall.late > 0 ? 'amber' : overall.total > 0 ? 'green' : undefined}
        />
        <Gauge
          percent={openRate}
          label="Opened"
          caption={`Campaign emails, last 90 days (${sent.length})`}
          rag={rateRag(openRate, 35, 20)}
        />
        <Gauge
          percent={clickRate}
          label="Clicked"
          caption="Readers who clicked a link"
          rag={rateRag(clickRate, 3, 1)}
        />
      </div>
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
        <section id="late" className="mb-6 scroll-mt-6">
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
