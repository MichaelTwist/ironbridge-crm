import Link from 'next/link';
import { Badge, Empty, linkClass } from '@/components/ui';
import { docState } from '@/lib/books';
import type { DocumentRow } from '@/lib/data/books';
import { formatGbp } from '@/lib/money';
import { label } from '@/lib/schemas';
import { formatPlainDate } from '@/lib/time';

const TONE: Record<string, string> = {
  draft: 'draft',
  sent: 'contacted',
  accepted: 'green',
  declined: 'on_hold',
  issued: 'active',
  overdue: 'red',
  paid: 'green',
  void: 'other',
  confirmed: 'active',
  completed: 'green',
  cancelled: 'other',
  received: 'green',
  approved: 'active',
};

/** A list of finance documents (quotes, orders, invoices, purchase orders, bills) with totals. */
export function DocumentTable({
  docs,
  today,
  showClient = true,
  party = 'Client',
  showDue = false,
}: {
  docs: DocumentRow[];
  today: string;
  showClient?: boolean;
  /** Heading for the other side: Client, or Supplier on purchase lists. */
  party?: string;
  /** Show the due date as its own column (bills to pay). */
  showDue?: boolean;
}) {
  if (docs.length === 0) return <Empty>Nothing here yet.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="text-left text-xs text-muted uppercase">
          <tr>
            <th className="py-2 pr-2">Number</th>
            <th className="py-2 pr-2">Reference</th>
            {showClient && <th className="py-2 pr-2">{party}</th>}
            <th className="py-2 pr-2">Date</th>
            {showDue && <th className="py-2 pr-2">Due</th>}
            <th className="py-2 pr-2">Status</th>
            <th className="py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {docs.map((d) => {
            const state = docState(d.kind, d.status, d.due_date, today);
            return (
              <tr key={d.id}>
                <td className="py-2 pr-2 whitespace-nowrap">
                  <Link className={linkClass} href={`/books/${d.id}`}>
                    {d.ref ?? 'Draft'}
                  </Link>
                </td>
                <td className="py-2 pr-2">{d.title ?? ''}</td>
                {showClient && <td className="py-2 pr-2">{d.organisation?.name}</td>}
                <td className="py-2 pr-2 whitespace-nowrap">
                  {d.issue_date ? formatPlainDate(d.issue_date) : ''}
                </td>
                {showDue && (
                  <td className="py-2 pr-2 whitespace-nowrap">
                    {d.due_date ? formatPlainDate(d.due_date) : ''}
                  </td>
                )}
                <td className="py-2 pr-2">
                  <Badge tone={TONE[state] ?? 'other'}>{label(state)}</Badge>
                  {state === 'overdue' && d.due_date && (
                    <span className="ml-2 text-xs text-muted">
                      due {formatPlainDate(d.due_date)}
                    </span>
                  )}
                </td>
                <td className="py-2 text-right tabular-nums">{formatGbp(d.total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
