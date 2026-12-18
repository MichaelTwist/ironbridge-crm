import Link from 'next/link';
import { ButtonLink, linkClass, PageHeader, Panel } from '@/components/ui';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import { DOC_KIND, docState, isPurchase, type DocKind } from '@/lib/books';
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
  purchase_order: ['draft', 'sent', 'received', 'cancelled'],
  bill: ['draft', 'approved', 'overdue', 'paid', 'void'],
} as const satisfies Record<DocKind, readonly string[]>;

/** Finance documents of one kind, filtered by status and (optionally) client or supplier. */
export async function DocumentListPage({
  kind,
  params,
  defaultStatus = '',
}: {
  kind: DocKind;
  params: Record<string, string | string[] | undefined>;
  /** The filter shown when none is chosen (bills to pay opens on approved bills). */
  defaultStatus?: string;
}) {
  const path = DOC_KIND[kind].path;
  const NAMES = {
    quote: ['Quotes', 'New quote'],
    order: ['Sales orders', 'New sales order'],
    invoice: ['Invoices', 'New invoice'],
    purchase_order: ['Purchase orders', 'New purchase order'],
    bill: ['Bills to pay', 'Enter a supplier bill'],
  } as const;
  const session = await requireSession(path);
  const today = londonDate(new Date().toISOString());
  const org = isUuid(params.organisation_id) ? params.organisation_id : undefined;
  const status =
    typeof params.status === 'string' &&
    (params.status === 'all' || (FILTERS[kind] as readonly string[]).includes(params.status))
      ? params.status === 'all'
        ? ''
        : params.status
      : defaultStatus;
  const all = await loadDocuments(kind, org ? { organisationId: org } : {});
  const docs = status
    ? all.filter((d) =>
        // "Approved" bills to pay include overdue ones; other filters match the shown state.
        kind === 'bill' && status === 'approved'
          ? d.status === 'approved'
          : docState(kind, d.status, d.due_date, today) === status,
      )
    : all;
  if (kind === 'bill')
    docs.sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'));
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
    p.set('status', s || 'all');
    if (!s && !defaultStatus) p.delete('status');
    if (org) p.set('organisation_id', org);
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };
  return (
    <>
      {kind !== 'quote' && kind !== 'order' && (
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
          canWriteIn(session, isPurchase(kind) || kind === 'invoice' ? 'books' : 'crm') && (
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
            Show all {isPurchase(kind) ? 'suppliers' : 'clients'}
          </Link>
        )}
      </nav>
      <Panel>
        <DocumentTable
          docs={docs}
          today={today}
          showClient={!org}
          party={isPurchase(kind) ? 'Supplier' : 'Client'}
          showDue={kind === 'bill' || kind === 'invoice'}
        />
      </Panel>
    </>
  );
}
