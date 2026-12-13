import Link from 'next/link';
import { ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { booksSummary, type InvoiceStatus } from '@/lib/books';
import { loadBooksSetting, loadDocuments, loadExpenses } from '@/lib/data/books';
import { formatGbp } from '@/lib/money';
import { label } from '@/lib/schemas';
import { addDays, londonDate } from '@/lib/time';
import { DocumentTable } from './DocumentTable';

type Props = { searchParams: Promise<{ period?: string }> };

export const metadata = { title: 'Books · IronBridge CRM' };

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
  const [invoices, quotes, orders, expenses, settings] = await Promise.all([
    loadDocuments('invoice'),
    loadDocuments('quote'),
    loadDocuments('order'),
    loadExpenses(),
    loadBooksSetting(),
  ]);
  const s = booksSummary(
    invoices.map((i) => ({ ...i, status: i.status as InvoiceStatus })),
    expenses,
    from,
    today,
  );
  const openQuotes = quotes.filter((q) => q.status === 'sent' || q.status === 'draft');
  const openOrders = orders.filter((o) => o.status === 'confirmed' || o.status === 'draft');
  const owed = invoices.filter((i) => i.status === 'issued');
  const recharge = expenses.filter((e) => e.rechargeable);

  return (
    <>
      <PageHeader
        title="Books"
        eyebrow={`Accounting system: ${label(settings.accounting_system)}`}
        actions={
          session.canWrite && (
            <>
              <ButtonLink href="/books/new?kind=quote" quiet>
                New quote
              </ButtonLink>
              <ButtonLink href="/books/new?kind=order" quiet>
                New sales order
              </ButtonLink>
              <ButtonLink href="/books/new?kind=invoice" quiet>
                New invoice
              </ButtonLink>
              <ButtonLink href="/books/expenses/new" quiet>
                Add expense
              </ButtonLink>
            </>
          )
        }
      />
      <nav aria-label="Books sections" className="mb-6 flex flex-wrap gap-2">
        <ButtonLink href="/books/quotes" quiet>
          Quotes
        </ButtonLink>
        <ButtonLink href="/books/orders" quiet>
          Sales orders
        </ButtonLink>
        <ButtonLink href="/books/invoices" quiet>
          Invoices
        </ButtonLink>
        <ButtonLink href="/books/ingots" quiet>
          Ingots
        </ButtonLink>
        <ButtonLink href="/books/profit-and-loss" quiet>
          Profit and loss
        </ButtonLink>
        <ButtonLink href="/books/expenses" quiet>
          Expenses
        </ButtonLink>
        {session.role === 'admin' && (
          <ButtonLink href="/books/export" quiet>
            Send to accounts
          </ButtonLink>
        )}
      </nav>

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
              s.personallyPaid > 0 ? `${formatGbp(s.personallyPaid)} paid personally` : 'expenses',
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

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-panel border border-line bg-surface p-4">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">Owed to you now</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums">
            {formatGbp(s.owed)}
          </p>
          <p className="text-sm text-muted">
            {s.owedCount} unpaid {s.owedCount === 1 ? 'invoice' : 'invoices'}
          </p>
        </div>
        <div
          className={`rounded-panel border p-4 ${s.overdueCount > 0 ? 'border-iron bg-iron-soft' : 'border-line bg-surface'}`}
        >
          <p className="text-xs font-medium tracking-wide text-muted uppercase">Overdue</p>
          <p
            className={`mt-1 font-display text-xl font-semibold tabular-nums ${s.overdueCount > 0 ? 'text-iron' : ''}`}
          >
            {formatGbp(s.overdue)}
          </p>
          <p className="text-sm text-muted">
            {s.overdueCount === 0 ? 'Nothing overdue' : `${s.overdueCount} past the due date`}
          </p>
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
        {invoices.length === 0 && quotes.length === 0 && expenses.length === 0 && (
          <Empty>Nothing in the books yet. Start with a quote, an invoice or an expense.</Empty>
        )}
      </div>
    </>
  );
}
