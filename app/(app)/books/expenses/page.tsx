import Link from 'next/link';
import { Badge, ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadExpenses } from '@/lib/data/books';
import { formatGbp } from '@/lib/money';
import { formatPlainDate } from '@/lib/time';

type Props = { searchParams: Promise<{ saved?: string }> };

export const metadata = { title: 'Expenses · IronBridge CRM' };

export default async function ExpensesPage({ searchParams }: Props) {
  const { saved } = await searchParams;
  const session = await requireSession('/books/expenses');
  const expenses = await loadExpenses();
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/books">
          Books
        </Link>
      </nav>
      <PageHeader
        title="Expenses"
        actions={
          session.canWrite && <ButtonLink href="/books/expenses/new">Add expense</ButtonLink>
        }
      />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          {saved === 'deleted' ? 'Expense deleted.' : 'Expense saved.'}
        </p>
      )}
      <Panel>
        {expenses.length === 0 ? (
          <Empty>No expenses yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="text-left text-xs text-muted uppercase">
                <tr>
                  <th className="py-2 pr-2">Date</th>
                  <th className="py-2 pr-2">Supplier</th>
                  <th className="py-2 pr-2">What for</th>
                  <th className="py-2 pr-2">Category</th>
                  <th className="py-2 pr-2">Engagement</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 pr-2 whitespace-nowrap">{formatPlainDate(e.spent_on)}</td>
                    <td className="py-2 pr-2">
                      <Link className={linkClass} href={`/books/expenses/${e.id}`}>
                        {e.supplier}
                      </Link>
                    </td>
                    <td className="py-2 pr-2">
                      {e.description}{' '}
                      {e.paid_by === 'personal' && <Badge tone="amber">To reclaim</Badge>}{' '}
                      {e.rechargeable && <Badge tone="prospect">Recharge</Badge>}
                    </td>
                    <td className="py-2 pr-2">{e.category?.name}</td>
                    <td className="py-2 pr-2">
                      {e.engagement && (
                        <Link className={linkClass} href={`/engagements/${e.engagement.id}`}>
                          {e.engagement.ref}
                        </Link>
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatGbp(e.total)}</td>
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
