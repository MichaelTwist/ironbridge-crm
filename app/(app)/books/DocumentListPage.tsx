import Link from 'next/link';
import { ButtonLink, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { invoiceState, type InvoiceStatus } from '@/lib/books';
import { loadDocuments } from '@/lib/data/books';
import { isUuid, must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate } from '@/lib/time';
import { DocumentTable } from './DocumentTable';

const FILTERS = {
  quote: ['draft', 'sent', 'accepted', 'declined'],
  order: ['draft', 'confirmed', 'completed', 'cancelled'],
  invoice: ['draft', 'issued', 'overdue', 'paid', 'void'],
} as const;

/** Quotes or invoices, filtered by status and (optionally) client. */
export async function DocumentListPage({
  kind,
  params,
}: {
  kind: 'quote' | 'order' | 'invoice';
  params: Record<string, string | string[] | undefined>;
}) {
  const path = `/books/${kind}s`;
  const NAMES = {
    quote: ['Quotes', 'New quote'],
    order: ['Sales orders', 'New sales order'],
    invoice: ['Invoices', 'New invoice'],
  } as const;
  const session = await requireSession(path);
  const today = londonDate(new Date().toISOString());
  const org = isUuid(params.organisation_id) ? params.organisation_id : undefined;
  const status =
    typeof params.status === 'string' &&
    (FILTERS[kind] as readonly string[]).includes(params.status)
      ? params.status
      : '';
  const all = await loadDocuments(kind, org ? { organisationId: org } : {});
  const docs = status
    ? all.filter(
        (d) =>
          (kind === 'invoice'
            ? invoiceState(d.status as InvoiceStatus, d.due_date, today)
            : d.status) === status,
      )
    : all;
  const orgName = org
    ? must(
        await (
          await supabaseServer()
        )
          .from('organisation')
          .select('name')
          .eq('id', org)
          .maybeSingle(),
        'organisation',
      )?.name
    : undefined;
  const q = (s: string) => {
    const p = new URLSearchParams();
    if (s) p.set('status', s);
    if (org) p.set('organisation_id', org);
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };
  return (
    <>
      {kind === 'invoice' && (
        <nav aria-label="Breadcrumb" className="mb-2 text-sm">
          <Link className={linkClass} href="/books">
            Books
          </Link>
        </nav>
      )}
      <PageHeader
        title={NAMES[kind][0]}
        eyebrow={orgName ? `For ${orgName}` : undefined}
        actions={
          session.canWrite && (
            <ButtonLink href={`/books/new?kind=${kind}${org ? `&organisation_id=${org}` : ''}`}>
              {NAMES[kind][1]}
            </ButtonLink>
          )
        }
      />
      {params.saved === 'deleted' && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Draft deleted.
        </p>
      )}
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2 text-sm">
        {['', ...FILTERS[kind]].map((s) => (
          <Link
            key={s || 'all'}
            href={q(s)}
            aria-current={s === status ? 'page' : undefined}
            className={`rounded-full px-3 py-1.5 ${
              s === status ? 'bg-network-soft text-network' : 'border border-line text-charcoal'
            }`}
          >
            {s ? label(s) : 'All'}
          </Link>
        ))}
        {org && (
          <Link
            className={`${linkClass} px-2 py-1.5`}
            href={status ? `${path}?status=${status}` : path}
          >
            Show all clients
          </Link>
        )}
      </nav>
      <Panel>
        <DocumentTable docs={docs} today={today} showClient={!org} />
      </Panel>
    </>
  );
}
