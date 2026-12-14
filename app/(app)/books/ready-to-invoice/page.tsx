import { makeFromDocument } from '../actions';
import { Empty, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { readyToInvoice } from '@/lib/books';
import { loadDocuments } from '@/lib/data/books';
import { londonDate } from '@/lib/time';
import { DocumentTable } from '../DocumentTable';

export const metadata = { title: 'Ready to invoice · IronBridge HQ' };

/**
 * The hand-off from sales to Books: work that's been won (a confirmed or completed sales order,
 * or an accepted quote with no order) and has no invoice yet.
 */
export default async function ReadyToInvoicePage() {
  const session = await requireSession('/books/ready-to-invoice');
  const today = londonDate(new Date().toISOString());
  const [quotes, orders, invoices] = await Promise.all([
    loadDocuments('quote'),
    loadDocuments('order'),
    loadDocuments('invoice'),
  ]);
  const ready = readyToInvoice([...orders, ...quotes, ...invoices]);
  return (
    <>
      <PageHeader title="Ready to invoice" eyebrow="Books" />
      <p className="-mt-3 mb-6 max-w-prose text-sm text-muted">
        Work sales has won that hasn&apos;t been invoiced yet. &quot;Make invoice&quot; starts a
        draft invoice with the same lines for you to check and issue.
      </p>
      <Panel title={`${ready.length} waiting`}>
        {ready.length === 0 ? (
          <Empty>Nothing waiting. Confirmed sales orders and accepted quotes appear here.</Empty>
        ) : (
          <>
            <DocumentTable docs={ready} today={today} />
            {session.canWrite && (
              <ul className="mt-4 flex flex-col gap-2 text-sm">
                {ready.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-3">
                    <form action={makeFromDocument}>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="target" value="invoice" />
                      <button
                        type="submit"
                        className="min-h-11 rounded-full bg-network px-4 font-semibold text-on-accent hover:bg-network-bright"
                      >
                        Make invoice
                      </button>
                    </form>
                    <span>
                      {d.ref} · {d.organisation?.name} · {d.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Panel>
    </>
  );
}
