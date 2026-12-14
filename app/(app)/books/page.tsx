import Link from 'next/link';
import { ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { Columns, Gauge, RagTile } from '@/components/charts';
import { billsToPay, booksSummary, readyToInvoice, type InvoiceStatus } from '@/lib/books';
import { byMonth, lastMonths, monthLabel, percent, rateRag } from '@/lib/dashboard';
import { loadBooksSetting, loadDocuments, loadExpenses } from '@/lib/data/books';
import { formatGbp } from '@/lib/money';
import { label } from '@/lib/schemas';
import { addDays, londonDate } from '@/lib/time';
import { DocumentTable } from './DocumentTable';

type Props = { searchParams: Promise<{ period?: string }> };

export const metadata = { title: 'Books · IronBridge HQ' };

const PERIODS = { month: 'This month', year: 'Last 12 months', all: 'All time' } as const;
type Period = keyof typeof PERIODS;

export default async function BooksPage({ searchParams }: Props) {
  const session = await requireSession('/books');
  const { period: p } = await searchParams;
  const period: Period = p === 'month' || p === 'all' ? p : 'year';
  const today = londonDate(new Date().toISOString());
  const from =
    period === 'month'
      ? `${today.slice(0, 8)}01`
      : period === 'year'
        ? addDays(today, -364)
        : '0000-01-01';
  const [invoices, quotes, orders, bills, expenses, settings] = await Promise.all([
    loadDocuments('invoice'),
    loadDocuments('quote'),
    loadDocuments('order'),
    loadDocuments('bill'),
    loadExpenses(),
    loadBooksSetting(),
  ]);
  const s = booksSummary(
    invoices.map((i) => ({ ...i, status: i.status as InvoiceStatus })),
    expenses,
    from,
    today,
    bills,
  );
  const openQuotes = quotes.filter((q) => q.status === 'sent' || q.status === 'draft');
  const openOrders = orders.filter((o) => o.status === 'confirmed' || o.status === 'draft');
  const owed = invoices.filter((i) => i.status === 'issued');
  const recharge = expenses.filter((e) => e.rechargeable);
  const ap = billsToPay(bills, today);
  const toPay = bills
    .filter((b) => b.status === 'approved')
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  const awaitingApproval = bills.filter((b) => b.status === 'draft').length;
  const ready = readyToInvoice([...orders, ...quotes, ...invoices]);
  const months = lastMonths(today, 6);
  const live = invoices.filter((i) => i.status !== 'draft' && i.status !== 'void');
  const invoicedByMonth = byMonth(
    live,
    (i) => i.issue_date,
    (i) => i.total,
    months,
  );
  const paidByMonth = byMonth(
    invoices.filter((i) => i.status === 'paid'),
    (i) => i.paid_on,
    (i) => i.total,
    months,
  );
  // Paid on or before the due date, of invoices paid in the last 12 months.
  const paidRecently = invoices.filter(
    (i) => i.status === 'paid' && i.paid_on && i.paid_on >= addDays(today, -364),
  );
  const paidOnTime = percent(
    paidRecently.filter((i) => !i.due_date || (i.paid_on ?? '') <= i.due_date).length,
    paidRecently.length,
  );
  const notOverdue = percent(s.owed - s.overdue, s.owed);
  const collected = percent(s.paid, s.invoiced);

  return (
    <>
      <PageHeader
        title="Books"
        eyebrow={`Accounting system: ${label(settings.accounting_system)}`}
        actions={
          session.canWrite && (
            <>
              <ButtonLink href="/books/ready-to-invoice" quiet>
                Ready to invoice
              </ButtonLink>
              <ButtonLink href="/books/new?kind=invoice" quiet>
                New invoice
              </ButtonLink>
              <ButtonLink href="/books/expenses/new" quiet>
                Add expense
              </ButtonLink>
              <ButtonLink href="/books/new?kind=bill" quiet>
                Enter a bill
              </ButtonLink>
            </>
          )
        }
      />

      <nav aria-label="Period" className="mb-3 flex flex-wrap gap-2 text-sm">
        {(Object.keys(PERIODS) as Period[]).map((k) => (
          <Link
            key={k}
            href={k === 'year' ? '/books' : `/books?period=${k}`}
            aria-current={k === period ? 'page' : undefined}
            className={`rounded-full px-3 py-1.5 ${
              k === period ? 'bg-network-soft text-network' : 'border border-line text-charcoal'
            }`}
          >
            {PERIODS[k]}
          </Link>
        ))}
      </nav>
      <div className="mb-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            ['Invoiced', formatGbp(s.invoiced), 'by invoice date'],
            ['Money in', formatGbp(s.paid), 'by date paid'],
            [
              'Spent',
              formatGbp(s.spent),
              s.personallyPaid > 0
                ? `${formatGbp(s.personallyPaid)} paid personally`
                : 'expenses and bills paid',
            ],
            ['Money in less spent', formatGbp(s.cashResult), 'a rough guide'],
          ] as const
        ).map(([k, v, sub]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-xl font-semibold tabular-nums">{v}</p>
            <p className="text-sm text-muted">{sub}</p>
          </div>
        ))}
      </div>
      <p className="mb-6 text-xs text-muted">
        These figures help run the business day to day. The accounting system holds the real books,
        and your accountant prepares the accounts from it.
      </p>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <RagTile
          title="Owed to you now"
          value={formatGbp(s.owed)}
          note={`${s.owedCount} unpaid ${s.owedCount === 1 ? 'invoice' : 'invoices'}`}
          rag={s.owedCount === 0 ? undefined : s.overdueCount > 0 ? 'amber' : 'green'}
        />
        <RagTile
          title="Overdue"
          value={formatGbp(s.overdue)}
          note={s.overdueCount === 0 ? 'Nothing overdue' : `${s.overdueCount} past the due date`}
          rag={s.overdueCount > 0 ? 'red' : s.owedCount > 0 ? 'green' : undefined}
          href="/books/invoices"
        />
        <RagTile
          title="Ready to invoice"
          value={String(ready.length)}
          note="Accepted quotes and orders not yet invoiced"
          rag={ready.length > 0 ? 'amber' : 'green'}
          href="/books/ready-to-invoice"
        />
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <RagTile
          title="You owe suppliers"
          value={formatGbp(ap.owed)}
          note={`${ap.count} approved ${ap.count === 1 ? 'bill' : 'bills'} to pay${
            awaitingApproval ? `, ${awaitingApproval} awaiting approval` : ''
          }`}
          rag={ap.count === 0 ? undefined : ap.overdueCount > 0 ? 'amber' : 'green'}
          href="/books/bills"
        />
        <RagTile
          title="Bills overdue"
          value={formatGbp(ap.overdue)}
          note={ap.overdueCount === 0 ? 'Nothing overdue' : `${ap.overdueCount} past the due date`}
          rag={ap.overdueCount > 0 ? 'red' : ap.count > 0 ? 'green' : undefined}
          href="/books/bills?status=overdue"
        />
        <RagTile
          title="Bills due in the next 7 days"
          value={formatGbp(ap.dueThisWeek)}
          note="Approved and not yet paid"
          href="/books/bills"
        />
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Gauge
          percent={collected}
          label="Collected"
          caption={`Money in against invoiced, ${PERIODS[period].toLowerCase()}`}
          rag={rateRag(collected, 80, 50)}
        />
        <Gauge
          percent={paidOnTime}
          label="Paid on time"
          caption={`Invoices paid in the last 12 months (${paidRecently.length})`}
          rag={rateRag(paidOnTime, 80, 60)}
        />
        <Gauge
          percent={notOverdue}
          label="Owed and not yet due"
          caption="Share of what you're owed that isn't late"
          rag={rateRag(notOverdue, 90, 70)}
        />
      </div>

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-panel border border-line bg-surface p-5">
          <h2 className="mb-3 font-display text-lg font-semibold">Invoiced, last 6 months</h2>
          <Columns
            caption="Invoiced by month, last 6 months"
            items={invoicedByMonth.map((m) => ({
              label: monthLabel(m.month),
              value: m.value,
              display: formatGbp(m.value),
            }))}
          />
        </div>
        <div className="rounded-panel border border-line bg-surface p-5">
          <h2 className="mb-3 font-display text-lg font-semibold">Money in, last 6 months</h2>
          <Columns
            caption="Money in by month, last 6 months"
            items={paidByMonth.map((m) => ({
              label: monthLabel(m.month),
              value: m.value,
              display: formatGbp(m.value),
            }))}
          />
        </div>
      </div>

      <div className="space-y-6">
        <Panel
          title="Unpaid invoices"
          actions={
            <Link className={`${linkClass} text-sm`} href="/books/invoices">
              All invoices
            </Link>
          }
        >
          <DocumentTable docs={owed} today={today} />
        </Panel>
        <Panel
          title="Bills to pay"
          actions={
            <Link className={`${linkClass} text-sm`} href="/books/bills?status=all">
              All supplier bills
            </Link>
          }
        >
          <DocumentTable docs={toPay} today={today} party="Supplier" showDue />
        </Panel>
        <Panel
          title="Open quotes"
          actions={
            <Link className={`${linkClass} text-sm`} href="/books/quotes">
              All quotes
            </Link>
          }
        >
          <DocumentTable docs={openQuotes} today={today} />
        </Panel>
        <Panel
          title="Open sales orders"
          actions={
            <Link className={`${linkClass} text-sm`} href="/books/orders">
              All sales orders
            </Link>
          }
        >
          <DocumentTable docs={openOrders} today={today} />
        </Panel>
        {recharge.length > 0 && (
          <Panel title="Expenses marked to recharge">
            <ul className="divide-y divide-line text-sm">
              {recharge.slice(0, 10).map((e) => (
                <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <Link className={linkClass} href={`/books/expenses/${e.id}`}>
                    {e.supplier}: {e.description}
                  </Link>
                  <span className="text-muted">
                    {e.engagement?.ref} · {formatGbp(e.total)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {invoices.length === 0 &&
          quotes.length === 0 &&
          expenses.length === 0 &&
          bills.length === 0 && (
            <Empty>Nothing in the books yet. Start with a quote, an invoice or an expense.</Empty>
          )}
      </div>
    </>
  );
}
