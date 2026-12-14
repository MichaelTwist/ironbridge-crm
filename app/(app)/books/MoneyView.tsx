import 'server-only';
import { ButtonLink, Panel } from '@/components/ui';
import { invoiceState, type InvoiceStatus } from '@/lib/books';
import { loadDocuments } from '@/lib/data/books';
import { formatGbp } from '@/lib/money';
import { londonDate } from '@/lib/time';
import { DocumentTable } from './DocumentTable';

/**
 * Everything money for one company or one engagement: the totals that matter, then its quotes,
 * sales orders and invoices, with "New quote" already pointed at it.
 */
export async function MoneyView({
  organisationId,
  engagementId,
  canWrite,
}: {
  organisationId: string;
  engagementId?: string;
  canWrite: boolean;
}) {
  const filter = engagementId ? { engagementId } : { organisationId };
  const [quotes, orders, invoices] = await Promise.all([
    loadDocuments('quote', filter),
    loadDocuments('order', filter),
    loadDocuments('invoice', filter),
  ]);
  const today = londonDate(new Date().toISOString());
  const issued = invoices.filter((i) => i.status === 'issued');
  const overdue = issued.filter(
    (i) => invoiceState(i.status as InvoiceStatus, i.due_date, today) === 'overdue',
  );
  const sum = (rows: { total: number }[]) => rows.reduce((s, r) => s + r.total, 0);
  const params = new URLSearchParams({ organisation_id: organisationId });
  if (engagementId) params.set('engagement_id', engagementId);
  const tiles: [string, string, string][] = [
    [
      'Quoted, awaiting answer',
      formatGbp(sum(quotes.filter((q) => q.status === 'sent'))),
      `${quotes.filter((q) => q.status === 'sent').length} sent`,
    ],
    [
      'Won',
      formatGbp(
        sum(orders.filter((o) => o.status === 'confirmed' || o.status === 'completed')) +
          sum(quotes.filter((q) => q.status === 'accepted')),
      ),
      'accepted quotes and confirmed orders',
    ],
    [
      'Invoiced',
      formatGbp(sum(invoices.filter((i) => i.status !== 'draft' && i.status !== 'void'))),
      'issued and paid',
    ],
    [
      'Owed',
      formatGbp(sum(issued)),
      overdue.length > 0 ? `${formatGbp(sum(overdue))} overdue` : 'nothing overdue',
    ],
  ];
  return (
    <>
      {canWrite && (
        <div className="mb-4 flex flex-wrap gap-2">
          <ButtonLink href={`/books/new?kind=quote&${params}`}>New quote</ButtonLink>
          <ButtonLink href={`/books/new?kind=order&${params}`} quiet>
            New sales order
          </ButtonLink>
        </div>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([title, value, note]) => (
          <div key={title} className="rounded-tile border border-line bg-surface p-4">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
            <p className="mt-1 font-display text-2xl font-semibold">{value}</p>
            <p className="text-xs text-muted">{note}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6">
        <Panel title="Quotes">
          <DocumentTable docs={quotes} today={today} showClient={false} />
        </Panel>
        <Panel title="Sales orders">
          <DocumentTable docs={orders} today={today} showClient={false} />
        </Panel>
        <Panel title="Invoices">
          <DocumentTable docs={invoices} today={today} showClient={false} />
        </Panel>
      </div>
    </>
  );
}
