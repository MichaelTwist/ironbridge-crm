import Link from 'next/link';
import { BarList, DashSection, Gauge, RagBadge, RagTile } from '@/components/charts';
import { ButtonLink, Empty, linkClass, PageHeader } from '@/components/ui';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import { percent, rateRag, withinDays } from '@/lib/dashboard';
import { loadDocuments } from '@/lib/data/books';
import { loadFollowUps } from '@/lib/data/follow-ups';
import { must } from '@/lib/data/db';
import { loadDeals } from '@/lib/data/pipeline';
import { bucketFollowUps, followUpRag, rivetFollowUpPrompt, type FollowUp } from '@/lib/follow-ups';
import { formatGbp } from '@/lib/money';
import { board, STAGE_NAMES } from '@/lib/pipeline';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatDate, formatPlainDate, londonDate } from '@/lib/time';

export const metadata = { title: 'CRM · IronBridge HQ' };

/** The CRM at a glance: follow-ups, live quotes, the pipeline and new enquiries. */
export default async function CrmDashboard() {
  const session = await requireSession('/crm');
  const canWrite = canWriteIn(session, 'crm');
  const today = londonDate(new Date().toISOString());
  const supabase = await supabaseServer();
  const [deals, quotes, followUps, enquiries] = await Promise.all([
    loadDeals(),
    loadDocuments('quote'),
    loadFollowUps(supabase, today),
    supabase
      .from('enquiry')
      .select('id, name, company, status, received_at')
      .order('received_at', { ascending: false })
      .limit(200),
  ]);
  const enq = must(enquiries, 'enquiries');

  // Follow-ups
  const f = bucketFollowUps(followUps, today);
  const dueNow = f.overdue.length + f.today.length;
  const allDue = dueNow + f.week.length;
  const onTrack = percent(allDue - f.overdue.length, allDue);

  // Quotes
  const live = quotes
    .filter((q) => q.status === 'sent')
    .sort((a, b) => (a.follow_up_on ?? '9999').localeCompare(b.follow_up_on ?? '9999'));
  const drafts = quotes.filter((q) => q.status === 'draft');
  const liveValue = live.reduce((s, q) => s + q.net, 0);
  const since = addDays(today, -180);
  const decided = quotes.filter(
    (q) => (q.status === 'accepted' || q.status === 'declined') && (q.issue_date ?? '') >= since,
  );
  const acceptance = percent(decided.filter((q) => q.status === 'accepted').length, decided.length);

  // Pipeline
  const b = board(deals);
  const openCount = b.columns.reduce((s, c) => s + c.items.length, 0);
  const closed = deals.filter(
    (d) => (d.stage === 'won' || d.stage === 'lost') && (d.closed_on ?? '') >= addDays(today, -90),
  );
  const winRate = percent(closed.filter((d) => d.stage === 'won').length, closed.length);
  const closingSoon = b.columns
    .flatMap((c) => c.items)
    .filter((d) => d.expected_close && d.expected_close <= addDays(today, 30));
  const slipped = closingSoon.filter((d) => d.expected_close! < today);

  // Enquiries
  const newEnq = enq.filter((e) => e.status === 'new');
  const month = enq.filter((e) => withinDays(londonDate(e.received_at), today, 30));

  const ageRag = (q: { follow_up_on: string | null; valid_until: string | null }) =>
    (q.valid_until && q.valid_until < today) || (q.follow_up_on && q.follow_up_on < today)
      ? ('red' as const)
      : !q.follow_up_on || q.follow_up_on === today
        ? ('amber' as const)
        : ('green' as const);

  return (
    <>
      <PageHeader
        title="CRM"
        eyebrow="Win the work"
        actions={
          canWrite && (
            <>
              <ButtonLink href="/pipeline/new">New deal</ButtonLink>
              <ButtonLink href="/books/new?kind=quote" quiet>
                New quote
              </ButtonLink>
            </>
          )
        }
      />

      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <RagTile
          title="Follow-ups due"
          value={String(dueNow)}
          note={`${f.overdue.length} overdue, ${f.today.length} today, ${f.week.length} later this week`}
          rag={followUpRag(f)}
          href="#follow-ups"
        />
        <RagTile
          title="Live quotes"
          value={formatGbp(liveValue)}
          note={`${live.length} sent, ${drafts.length} in draft`}
          rag={
            live.some((q) => ageRag(q) === 'red')
              ? 'red'
              : live.some((q) => ageRag(q) === 'amber')
                ? 'amber'
                : 'green'
          }
          href="#quotes"
        />
        <RagTile
          title="Pipeline, weighted"
          value={formatGbp(b.weighted)}
          note={`${formatGbp(b.total)} across ${openCount} open deals`}
          rag={slipped.length > 0 ? 'amber' : undefined}
          href="#pipeline"
        />
        <RagTile
          title="New enquiries"
          value={String(newEnq.length)}
          note={`${month.length} in the last 30 days`}
          rag={newEnq.length > 0 ? 'amber' : 'green'}
          href="#enquiries"
        />
      </div>

      <div className="mb-10 grid gap-3 sm:grid-cols-3">
        <Gauge
          percent={winRate}
          label="Win rate"
          caption={`Deals closed in the last 90 days (${closed.length})`}
          rag={rateRag(winRate, 40, 20)}
        />
        <Gauge
          percent={acceptance}
          label="Quotes accepted"
          caption={`Quotes decided in the last 6 months (${decided.length})`}
          rag={rateRag(acceptance, 50, 30)}
        />
        <Gauge
          percent={onTrack}
          label="Follow-ups on time"
          caption={`Due this week and not overdue (${allDue})`}
          rag={rateRag(onTrack, 90, 70)}
        />
      </div>

      <div id="follow-ups" className="scroll-mt-6">
        <DashSection title="Follow-ups">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <ButtonLink href={`/ask?q=${encodeURIComponent(rivetFollowUpPrompt(f))}`}>
              Ask Rivet to draft the chasers
            </ButtonLink>
            <p className="text-sm text-muted">
              Rivet drafts each email; you check it and open it in Outlook to send.
            </p>
          </div>
          {allDue === 0 ? (
            <Empty>
              Nothing to chase this week. Set a follow-up date on a quote or a next step on a deal.
            </Empty>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              <FollowUpList title="Overdue" items={f.overdue} rag="red" />
              <FollowUpList title="Today" items={f.today} rag="amber" />
              <FollowUpList title="This week" items={f.week} rag="green" />
            </div>
          )}
        </DashSection>
      </div>

      <div id="quotes" className="scroll-mt-6">
        <DashSection title="Live quotes" href="/books/quotes" linkText="All quotes">
          {live.length === 0 ? (
            <Empty>No quotes out with clients.</Empty>
          ) : (
            <div className="overflow-x-auto rounded-tile border border-line bg-surface">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted uppercase">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2">Quote</th>
                    <th className="px-3 py-2">Company</th>
                    <th className="px-3 py-2 text-right">Value</th>
                    <th className="px-3 py-2">Sent</th>
                    <th className="px-3 py-2">Follow up</th>
                    <th className="px-3 py-2">Valid until</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {live.map((q) => {
                    const rag = ageRag(q);
                    return (
                      <tr key={q.id} className="border-b border-line last:border-0">
                        <td className="px-3 py-2">
                          <Link className={linkClass} href={`/books/${q.id}`}>
                            {q.ref ?? 'Quote'} {q.title}
                          </Link>
                        </td>
                        <td className="px-3 py-2">{q.organisation?.name ?? '–'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatGbp(q.net)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {q.issue_date ? formatPlainDate(q.issue_date) : '–'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {q.follow_up_on ? formatPlainDate(q.follow_up_on) : 'Not set'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {q.valid_until ? formatPlainDate(q.valid_until) : '–'}
                        </td>
                        <td className="px-3 py-2">
                          <RagBadge rag={rag}>
                            {q.valid_until && q.valid_until < today
                              ? 'Expired'
                              : q.follow_up_on && q.follow_up_on < today
                                ? 'Chase overdue'
                                : !q.follow_up_on
                                  ? 'No follow-up'
                                  : q.follow_up_on === today
                                    ? 'Chase today'
                                    : 'Waiting'}
                          </RagBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DashSection>
      </div>

      <div id="pipeline" className="scroll-mt-6">
        <DashSection title="Pipeline" href="/pipeline" linkText="Open the board">
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-semibold">Value by stage</h3>
              <BarList
                items={b.columns.map((c) => ({
                  label: `${STAGE_NAMES[c.stage]} (${c.items.length})`,
                  value: c.total,
                  display: formatGbp(c.total),
                }))}
              />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold">Expected to close in the next 30 days</h3>
              {closingSoon.length === 0 ? (
                <p className="text-sm text-muted">No open deals due to close this month.</p>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {closingSoon.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                      <Link className={linkClass} href={`/pipeline/${d.id}`}>
                        {d.title}
                      </Link>
                      <span className="flex items-center gap-3 whitespace-nowrap">
                        <span className="tabular-nums">{formatGbp(d.value_gbp)}</span>
                        {d.expected_close! < today ? (
                          <RagBadge rag="amber">Date passed</RagBadge>
                        ) : (
                          <span className="text-muted">{formatPlainDate(d.expected_close!)}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </DashSection>
      </div>

      <div id="enquiries" className="scroll-mt-6">
        <DashSection title="Latest enquiries" href="/enquiries" linkText="All enquiries">
          {enq.length === 0 ? (
            <Empty>No enquiries yet.</Empty>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {enq.slice(0, 6).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <Link className={linkClass} href={`/enquiries/${e.id}`}>
                    {e.name}
                    {e.company ? `, ${e.company}` : ''}
                  </Link>
                  <span className="flex items-center gap-3 whitespace-nowrap text-muted">
                    {e.status === 'new' && <RagBadge rag="amber">New</RagBadge>}
                    {formatDate(e.received_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DashSection>
      </div>
    </>
  );
}

function FollowUpList({
  title,
  items,
  rag,
}: {
  title: string;
  items: FollowUp[];
  rag: 'red' | 'amber' | 'green';
}) {
  return (
    <div className="rounded-tile border border-line bg-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <RagBadge rag={rag}>{String(items.length)}</RagBadge>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">None.</p>
      ) : (
        <ul className="space-y-3 text-sm">
          {items.map((i) => (
            <li key={`${i.kind}-${i.id}`}>
              <Link className={`${linkClass} font-medium`} href={i.link}>
                {i.title}
              </Link>
              <p className="text-muted">
                {i.what}
                {i.company ? ` · ${i.company}` : ''}
                {i.contactName ? ` · ${i.contactName}` : ''}
              </p>
              <p className="text-xs text-muted">
                {formatPlainDate(i.due)} · {formatGbp(i.value)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
