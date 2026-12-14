import Link from 'next/link';
import { BarList, DashSection, Gauge, RagBadge, RagTile } from '@/components/charts';
import { ButtonLink, Empty, linkClass, PageHeader } from '@/components/ui';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import { creditBalance, formatMinutes } from '@/lib/credits';
import { paceRag, percent, rateRag } from '@/lib/dashboard';
import { must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { loadAllClientIngots } from '@/lib/data/ingots';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatPlainDate, londonDate } from '@/lib/time';

export const metadata = { title: 'Delivery · IronBridge HQ' };

/** Delivery at a glance: is each engagement keeping pace, where the time went, who's running low. */
export default async function DeliveryDashboard() {
  const session = await requireSession('/delivery');
  const canWrite = canWriteIn(session, 'delivery');
  const today = londonDate(new Date().toISOString());
  const monthStart = `${today.slice(0, 8)}01`;
  const supabase = await supabaseServer();
  const [engagements, tasks, time, framework] = await Promise.all([
    supabase
      .from('engagement')
      .select(
        'id, ref, title, status, start_date, end_date, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name)',
      )
      .in('status', ['active', 'proposed'])
      .is('archived_at', null)
      .order('ref', { ascending: false })
      .limit(100),
    supabase
      .from('programme_task')
      .select('engagement_id, duration_days, percent_complete, completed_on')
      .limit(5000),
    supabase
      .from('time_entry')
      .select('engagement_id, minutes, billable, work_date')
      .gte('work_date', monthStart)
      .lte('work_date', today)
      .limit(5000),
    loadFramework(),
  ]);
  const work = must(engagements, 'engagements');
  const taskRows = must(tasks, 'programme');
  const timeRows = must(time, 'time');
  const clients = await loadAllClientIngots(framework.credits);
  const creditName = framework.credits.credit_name;

  // How much of each programme is done, weighted by task length.
  const done = new Map<string, { weight: number; done: number }>();
  for (const t of taskRows) {
    const w = Math.max(t.duration_days, 1);
    const pc = t.completed_on ? 100 : t.percent_complete;
    const cur = done.get(t.engagement_id) ?? { weight: 0, done: 0 };
    done.set(t.engagement_id, { weight: cur.weight + w, done: cur.done + w * pc });
  }
  const doneOf = (id: string) => {
    const d = done.get(id);
    return d && d.weight > 0 ? Math.round(d.done / d.weight) : null;
  };

  const active = work.filter((e) => e.status === 'active');
  const proposed = work.filter((e) => e.status === 'proposed');
  const rows = active.map((e) => {
    const pct = doneOf(e.id);
    return {
      ...e,
      done: pct,
      pace: paceRag({ start: e.start_date, end: e.end_date, done: pct, today }),
    };
  });
  const behind = rows.filter((r) => r.pace?.rag === 'red');
  const watch = rows.filter((r) => r.pace?.rag === 'amber');
  const paced = rows.filter((r) => r.pace);
  const onPace = percent(paced.filter((r) => r.pace!.rag === 'green').length, paced.length);
  const endingSoon = rows.filter((r) => r.end_date && r.end_date <= addDays(today, 14));

  // Time this month.
  const names = new Map(work.map((e) => [e.id, `${e.ref} ${e.title}`]));
  const byEngagement = new Map<string, number>();
  let minutes = 0;
  let billable = 0;
  for (const t of timeRows) {
    minutes += t.minutes;
    if (t.billable) billable += t.minutes;
    const k = t.engagement_id ?? 'none';
    byEngagement.set(k, (byEngagement.get(k) ?? 0) + t.minutes);
  }
  const billableShare = percent(billable, minutes);
  const timeBars = [...byEngagement.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, m]) => ({
      label: id === 'none' ? 'Not on an engagement' : (names.get(id) ?? 'Closed engagement'),
      value: m,
      display: formatMinutes(m),
      href: id === 'none' ? undefined : `/engagements/${id}`,
    }));

  // Prepaid balances.
  const balances = clients
    .map((c) => ({
      ...c,
      bal: creditBalance(c.ledger, c.usage, today, framework.credits.low_balance_percent),
    }))
    .filter((c) => c.bal.bought > 0);
  const low = balances.filter((c) => c.bal.low);

  return (
    <>
      <PageHeader
        title="Delivery"
        eyebrow="Do the work"
        actions={
          canWrite && (
            <>
              <ButtonLink href="/time">Log time</ButtonLink>
              <ButtonLink href="/engagements/new" quiet>
                New engagement
              </ButtonLink>
            </>
          )
        }
      />

      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <RagTile
          title="Live engagements"
          value={String(active.length)}
          note={`${proposed.length} proposed`}
          href="#engagements"
        />
        <RagTile
          title="Behind plan"
          value={String(behind.length + watch.length)}
          note={`${behind.length} well behind, ${watch.length} slipping`}
          rag={behind.length > 0 ? 'red' : watch.length > 0 ? 'amber' : 'green'}
          href="#engagements"
        />
        <RagTile
          title="Time this month"
          value={formatMinutes(minutes)}
          note={`${formatMinutes(billable)} billable`}
          href="#time"
        />
        <RagTile
          title={`Low ${creditName} balances`}
          value={String(low.length)}
          note={`of ${balances.length} clients with prepaid time`}
          rag={balances.length === 0 ? undefined : low.length > 0 ? 'amber' : 'green'}
          href="#balances"
        />
      </div>

      <div className="mb-10 grid gap-3 sm:grid-cols-3">
        <Gauge
          percent={onPace}
          label="Engagements on pace"
          caption={`Work done against time gone (${paced.length} with dates)`}
          rag={rateRag(onPace, 80, 50)}
        />
        <Gauge
          percent={billableShare}
          label="Billable time"
          caption="Share of this month's hours"
          rag={rateRag(billableShare, 70, 50)}
        />
        <Gauge
          percent={percent(
            rows.reduce((s, r) => s + (r.done ?? 0), 0),
            rows.filter((r) => r.done !== null).length * 100,
          )}
          label="Programme complete"
          caption="Average across live engagements"
        />
      </div>

      <div id="engagements" className="scroll-mt-6">
        <DashSection title="Live engagements" href="/engagements" linkText="All engagements">
          {rows.length === 0 ? (
            <Empty>No live engagements.</Empty>
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.id} className="rounded-tile border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      className={`${linkClass} font-medium`}
                      href={`/engagements/${r.id}/programme`}
                    >
                      {r.ref} {r.title}
                    </Link>
                    {r.pace ? (
                      <RagBadge rag={r.pace.rag}>
                        {r.pace.rag === 'green'
                          ? 'On pace'
                          : r.pace.rag === 'amber'
                            ? 'Slipping'
                            : 'Behind'}
                      </RagBadge>
                    ) : (
                      <span className="text-xs text-muted">No dates or programme yet</span>
                    )}
                  </div>
                  <p className="text-sm text-muted">
                    {r.organisation?.name ?? ''}
                    {r.end_date ? ` · ends ${formatPlainDate(r.end_date)}` : ''}
                  </p>
                  {r.done !== null && (
                    <div className="mt-2 space-y-1 text-xs text-muted">
                      <Progress label="Work done" value={r.done} />
                      {r.pace && <Progress label="Time gone" value={r.pace.elapsed} quiet />}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {endingSoon.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              Ending in the next two weeks: {endingSoon.map((e) => e.ref).join(', ')}. Time to line
              up the next piece of work.
            </p>
          )}
        </DashSection>
      </div>

      <div id="time" className="scroll-mt-6">
        <DashSection title="Where the time went this month" href="/time" linkText="Time">
          <BarList items={timeBars} empty="No time logged this month yet." />
        </DashSection>
      </div>

      <div id="balances" className="scroll-mt-6">
        <DashSection
          title={`Prepaid ${creditName} balances`}
          href="/books/ingots"
          linkText="Details"
        >
          <BarList
            items={balances
              .sort((a, b) => a.bal.available - b.bal.available)
              .map((c) => ({
                label: c.name,
                value: Math.max(c.bal.available, 0),
                display: `${c.bal.available} left${c.bal.low ? ' · low' : ''}`,
                href: `/organisations/${c.organisationId}/credits`,
                critical: c.bal.low,
              }))}
            empty="No client has bought prepaid time yet."
          />
          {low.length > 0 && (
            <p className="mt-3 flex items-center gap-2 text-sm">
              <RagBadge rag="amber">Low</RagBadge>
              Bars in red are at or under the low-balance warning set in Settings.
            </p>
          )}
        </DashSection>
      </div>
    </>
  );
}

function Progress({ label, value, quiet }: { label: string; value: number; quiet?: boolean }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2">
      <span>{label}</span>
      <svg
        viewBox="0 0 100 6"
        preserveAspectRatio="none"
        className="h-1.5 w-full"
        aria-hidden="true"
      >
        <title>{`${label}: ${value}%`}</title>
        <rect width="100" height="6" rx="3" className="fill-shade" />
        {value > 0 && (
          <rect width={value} height="6" rx="3" className={quiet ? 'fill-muted' : 'fill-network'} />
        )}
      </svg>
      <span className="text-right tabular-nums">{value}%</span>
    </div>
  );
}
