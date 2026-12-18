import Link from 'next/link';
import { ModuleHint } from '@/components/ModuleContext';
import { moduleForDocument } from '@/lib/nav';
import { notFound } from 'next/navigation';
import { ActionForm, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { Logo } from '@/components/Logo';
import { PrintButton } from '@/components/PrintButton';
import {
  Badge,
  ButtonLink,
  dangerButton,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import {
  asDocKind,
  DOC_KIND,
  docState,
  isPurchase,
  linesEditable,
  VAT_CODES,
  VAT_LABEL,
} from '@/lib/books';
import {
  categoryOptions,
  loadBooksSetting,
  loadDocument,
  loadDocuments,
  loadServiceItems,
} from '@/lib/data/books';
import { isUuid } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { formatGbp } from '@/lib/money';
import { DocumentTable } from '../DocumentTable';
import { LineEditor } from '../LineEditor';
import { label } from '@/lib/schemas';
import { formatPlainDate, londonDate } from '@/lib/time';
import {
  addCreditPack,
  approveBill,
  deleteDocument,
  deleteLine,
  makeFromDocument,
  issueInvoice,
  markBillPaid,
  markInvoicePaid,
  saveLines,
  setDocumentStatus,
  voidBill,
  voidInvoice,
} from '../actions';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; problem?: string; line?: string }>;
};

export const metadata = { title: 'Document · IronBridge HQ' };

const SAVED: Record<string, string> = {
  details: 'Details saved.',
  issued: 'Invoice issued. Print it or save it as a PDF to send.',
  paid: 'Marked as paid.',
  void: 'Invoice voided. Raise a new invoice if one is still needed.',
  sent: 'Marked as sent.',
  accepted: 'Quote accepted. Turn it into an invoice when you are ready to bill.',
  declined: 'Marked as declined.',
  draft: 'Back to draft.',
  'lines-saved': 'Lines saved.',
  'from-quote': 'Made from the quote. Check the lines before going further.',
  'from-order':
    'Draft invoice made from the sales order. Change the lines to bill part of it, then issue it.',
  confirmed: 'Sales order confirmed. Its lines are now fixed.',
  completed: 'Sales order marked completed.',
  cancelled: 'Marked as cancelled.',
  received: 'Marked as received. Enter the supplier’s bill when it arrives.',
  approved: 'Bill approved. It is now on the bills to pay list and ready for the accounts export.',
  'bill-paid': 'Bill marked as paid.',
  'bill-void': 'Bill voided.',
  'from-purchase_order':
    'Draft bill made from the purchase order. Add the supplier’s invoice number and check the lines match their bill.',
};
const PROBLEM: Record<string, string> = {
  locked: "This can't be changed any more.",
  delete: 'Only a draft can be deleted.',
  status: "That status change wasn't accepted.",
  invoice: "We couldn't make the invoice. Try again.",
  order: "We couldn't make the sales order. Try again.",
  bill: "We couldn't make the bill. Try again.",
  lines: 'The invoice was made but its lines were not copied. Add them by hand.',
  'new-lines': 'Saved, but the lines were not. Type them in again below.',
};

const n2 = (v: number) => v.toLocaleString('en-GB', { maximumFractionDigits: 2 });

export default async function DocumentPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { saved, problem } = await searchParams;
  const session = await requireSession(`/books/${id}`);
  const [doc, settings, framework] = await Promise.all([
    loadDocument(id),
    loadBooksSetting(),
    loadFramework(),
  ]);
  if (!doc) notFound();
  const today = londonDate(new Date().toISOString());
  const kind = asDocKind(doc.kind);
  const isQuote = kind === 'quote';
  const isOrder = kind === 'order';
  const isInvoice = kind === 'invoice';
  const isPO = kind === 'purchase_order';
  const isBill = kind === 'bill';
  const buying = isPurchase(kind);
  const names = DOC_KIND[kind];
  // Documents made from this one (orders, invoices, or bills from a purchase order), and for an
  // order how much has been billed.
  const derived =
    isInvoice || isBill
      ? []
      : isPO
        ? await loadDocuments('bill', { sourceId: id })
        : [
            ...(isQuote ? await loadDocuments('order', { sourceId: id }) : []),
            ...(await loadDocuments('invoice', { sourceId: id })),
          ];
  const categories = buying ? await categoryOptions() : [];
  const services = buying ? [] : await loadServiceItems();
  const categoryName = new Map(categories.map((c) => [c.value, c.label]));
  const invoicedSoFar =
    derived
      .filter((d) => d.kind === 'invoice' && (d.status === 'issued' || d.status === 'paid'))
      .reduce((t, d) => t + Math.round(d.total * 100), 0) / 100;
  const state = docState(kind, doc.status, doc.due_date, today);
  const editable = linesEditable(kind, doc.status);
  const canWrite = canWriteIn(session, moduleForDocument(kind));
  // Invoices and bills are locked once issued or approved; only a draft's details change.
  const posts = isInvoice || isBill;
  const isAdmin = session.role === 'admin';
  const vatOn = settings.vat_registered;
  const showVat = vatOn || doc.vat !== 0;
  const editing = canWrite && editable;
  const creditLines = doc.lines.filter((l) => l.is_credits);
  const listPath = names.path;
  const heading = doc.ref ?? `Draft ${names.one.toLowerCase()}`;
  const unit = framework.credits.credit_name;
  const vatOptions = VAT_CODES.map((c) => ({ value: c, label: VAT_LABEL[c] }));

  return (
    <>
      <ModuleHint module={moduleForDocument(kind)} />
      <nav aria-label="Breadcrumb" className="mb-2 text-sm print:hidden">
        <Link className={linkClass} href={isQuote || isOrder ? '/pipeline' : '/books'}>
          {isQuote || isOrder ? 'CRM' : 'Books'}
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={listPath}>
          {isBill ? 'Bills to pay' : names.many}
        </Link>
      </nav>
      <div className="print:hidden">
        <PageHeader
          title={doc.title ? `${heading}: ${doc.title}` : heading}
          eyebrow={<Badge tone={state === 'overdue' ? 'red' : 'other'}>{label(state)}</Badge>}
          actions={
            <>
              <PrintButton />
              {canWrite && (!posts || doc.status === 'draft') && (
                <ButtonLink href={`/books/${id}/edit`} quiet>
                  Edit details
                </ButtonLink>
              )}
            </>
          }
        />
        {saved && SAVED[saved] && (
          <p
            role="status"
            className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
          >
            {SAVED[saved]}
          </p>
        )}
        {problem && PROBLEM[problem] && (
          <p role="alert" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
            {PROBLEM[problem]}
          </p>
        )}
        {isInvoice && doc.status === 'draft' && (
          <p className="mb-4 text-sm text-muted">
            This is a draft: it gets its invoice number when an admin issues it. After that it
            can&apos;t be changed, only marked paid or voided.
          </p>
        )}
        {isBill && doc.status === 'draft' && (
          <p className="mb-4 text-sm text-muted">
            This bill is a draft. Give every line a category, then an admin approves it. After that
            it is locked, shows on the bills to pay list and goes to the accounts export.
          </p>
        )}
        {doc.status === 'void' && doc.void_reason && (
          <p className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
            Voided: {doc.void_reason}
          </p>
        )}
      </div>

      {/* The document as the client sees it (and as it prints). */}
      <article className="mb-6 rounded-panel border border-line bg-surface p-6 sm:p-10 print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <Logo width={240} />
          <div className="text-right text-sm">
            <p className="font-display text-2xl font-semibold uppercase">
              {isInvoice && doc.status === 'draft' ? 'Draft invoice' : names.one}
            </p>
            {doc.ref && <p className="mt-1 font-semibold">{doc.ref}</p>}
            {doc.issue_date && <p>Date: {formatPlainDate(doc.issue_date)}</p>}
            {isQuote && doc.valid_until && <p>Valid until: {formatPlainDate(doc.valid_until)}</p>}
            {isQuote && doc.follow_up_on && (doc.status === 'sent' || doc.status === 'draft') && (
              <p className="print:hidden">Follow up on: {formatPlainDate(doc.follow_up_on)}</p>
            )}
            {posts && doc.due_date && <p>Payment due: {formatPlainDate(doc.due_date)}</p>}
            {doc.customer_reference && (
              <p>
                {isBill
                  ? 'Supplier’s invoice no.'
                  : isPO
                    ? 'Supplier’s reference'
                    : 'Your reference'}
                : {doc.customer_reference}
              </p>
            )}
            {doc.status === 'paid' && doc.paid_on && (
              <p className="mt-1 font-semibold text-ok">Paid {formatPlainDate(doc.paid_on)}</p>
            )}
          </div>
        </div>

        <div className="mt-8 grid gap-6 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted uppercase">
              {isQuote ? 'Prepared for' : isOrder ? 'Client' : buying ? 'Supplier' : 'Bill to'}
            </p>
            <p className="mt-1 font-semibold">{doc.organisation?.name}</p>
            {doc.contact && (
              <p>
                FAO {doc.contact.first_name} {doc.contact.last_name}
              </p>
            )}
            {doc.organisation?.address && (
              <p className="whitespace-pre-line">{doc.organisation.address}</p>
            )}
            {doc.organisation?.postcode && <p>{doc.organisation.postcode}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">
              {isPO ? 'Ordered by' : isBill ? 'Billed to' : 'From'}
            </p>
            <p className="mt-1 font-semibold">{settings.legal_name}</p>
            {settings.address && <p className="whitespace-pre-line">{settings.address}</p>}
            {settings.email && <p>{settings.email}</p>}
          </div>
        </div>

        {doc.title && <p className="mt-8 font-display text-lg font-semibold">{doc.title}</p>}
        {doc.engagement && <p className="text-sm text-muted">Engagement {doc.engagement.ref}</p>}

        {editing && (
          <div className="mt-4">
            <LineEditor
              documentId={id}
              vatOn={vatOn}
              action={saveLines}
              categories={buying ? categories : undefined}
              services={buying ? undefined : services}
              initial={doc.lines
                .filter((l) => !l.is_credits)
                .map((l) => ({
                  id: l.id,
                  description: l.description,
                  quantity: String(l.quantity),
                  unit_price: String(l.unit_price),
                  vat_code: l.vat_code,
                  category_id: l.category_id,
                  service_item_id: l.service_item_id,
                }))}
            />
            {creditLines.length > 0 && (
              <ul className="mt-4 space-y-1 text-sm print:hidden">
                {creditLines.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {l.description} · {formatGbp(l.net)}
                    </span>
                    <form action={deleteLine}>
                      <input type="hidden" name="id" value={l.id} />
                      <input type="hidden" name="document_id" value={id} />
                      <button
                        type="submit"
                        className="text-iron underline-offset-4 hover:underline"
                      >
                        Remove pack
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className={`mt-4 overflow-x-auto ${editing ? 'hidden print:block' : ''}`}>
          <table className="w-full min-w-[32rem] text-sm">
            <thead className="border-b border-line text-left text-xs text-muted uppercase">
              <tr>
                <th className="py-2 pr-2">Description</th>
                <th className="py-2 pr-2 text-right">Qty</th>
                <th className="py-2 pr-2 text-right">Price</th>
                {showVat && <th className="py-2 pr-2 text-right">VAT</th>}
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {doc.lines.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted">
                    No lines yet.
                  </td>
                </tr>
              )}
              {doc.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-2 whitespace-pre-line">
                    {l.description}
                    {buying && (
                      <span className="block text-xs text-muted print:hidden">
                        {l.category_id ? categoryName.get(l.category_id) : 'No category yet'}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">{n2(l.quantity)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatGbp(l.unit_price)}</td>
                  {showVat && (
                    <td className="py-2 pr-2 text-right whitespace-nowrap">
                      {VAT_LABEL[l.vat_code]}
                    </td>
                  )}
                  <td className="py-2 text-right tabular-nums">{formatGbp(l.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl
          className={`mt-4 ml-auto w-full max-w-xs space-y-1 text-sm ${editing ? 'hidden print:block' : ''}`}
        >
          {showVat && (
            <>
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatGbp(doc.net)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>VAT</dt>
                <dd className="tabular-nums">{formatGbp(doc.vat)}</dd>
              </div>
            </>
          )}
          <div className="flex justify-between border-t border-line pt-2 font-semibold">
            <dt>{isInvoice ? 'Total due' : isBill ? 'Total to pay' : 'Total'}</dt>
            <dd className="tabular-nums">{formatGbp(doc.total)}</dd>
          </div>
        </dl>

        {doc.notes && <p className="mt-8 text-sm whitespace-pre-line">{doc.notes}</p>}

        {isInvoice &&
          doc.status !== 'paid' &&
          doc.status !== 'void' &&
          (settings.bank_sort_code || settings.invoice_note) && (
            <div className="mt-8 text-sm">
              {settings.bank_sort_code && settings.bank_account_number && (
                <>
                  <p className="font-semibold">How to pay</p>
                  <p>
                    Bank transfer to {settings.bank_account_name ?? settings.legal_name}
                    {settings.bank_name ? `, ${settings.bank_name}` : ''}. Sort code{' '}
                    {settings.bank_sort_code}, account {settings.bank_account_number}. Please quote{' '}
                    {doc.ref ?? 'the invoice number'}.
                  </p>
                </>
              )}
              {settings.invoice_note && (
                <p className="mt-2 whitespace-pre-line">{settings.invoice_note}</p>
              )}
            </div>
          )}

        <p className="mt-10 border-t border-line pt-3 text-xs text-muted">
          {settings.legal_name}
          {settings.company_number
            ? `. Registered in England and Wales, company number ${settings.company_number}`
            : ''}
          {vatOn && settings.vat_number ? `. VAT number ${settings.vat_number}` : ''}.
        </p>
      </article>

      {/* Working controls: never printed. */}
      <div className="space-y-6 print:hidden">
        {canWrite && editable && !buying && (
          <div className="max-w-md">
            <Panel title={`Add a ${unit} pack`}>
              <p className="mb-3 text-sm text-muted">
                Prepaid credits at {formatGbp(framework.credits.credit_value_gbp)} each.
                {!isInvoice
                  ? ' When the invoice for this is paid, they go onto the client’s balance.'
                  : ' When this invoice is marked paid, they go onto the client’s balance automatically.'}
              </p>
              <ActionForm action={addCreditPack}>
                <input type="hidden" name="document_id" value={id} />
                <TextInput
                  name="credits"
                  label={`Number of ${unit}`}
                  required
                  inputMode="numeric"
                />
                {vatOn && (
                  <Select
                    name="pack_vat_code"
                    label="VAT"
                    options={vatOptions}
                    defaultValue="standard"
                  />
                )}
                <SubmitButton>Add pack</SubmitButton>
              </ActionForm>
            </Panel>
          </div>
        )}

        {canWrite && !posts && (
          <Panel title={`${names.one} progress`}>
            <div className="flex flex-wrap gap-2">
              {(isQuote
                ? (['sent', 'accepted', 'declined', 'draft'] as const)
                : isPO
                  ? (['sent', 'received', 'cancelled', 'draft'] as const)
                  : (['confirmed', 'completed', 'cancelled', 'draft'] as const)
              )
                .filter((st) => st !== doc.status)
                .map((st) => (
                  <form key={st} action={setDocumentStatus}>
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="status" value={st} />
                    <button type="submit" className={quietButton}>
                      {st === 'draft' ? 'Back to draft' : `Mark ${label(st).toLowerCase()}`}
                    </button>
                  </form>
                ))}
              {isQuote && (
                <form action={makeFromDocument}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="target" value="order" />
                  <button type="submit" className={quietButton}>
                    Make a sales order from this quote
                  </button>
                </form>
              )}
              <form action={makeFromDocument}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="target" value={isPO ? 'bill' : 'invoice'} />
                <button type="submit" className={quietButton}>
                  {isPO
                    ? 'Enter the supplier’s bill for this order'
                    : `Make an invoice from this ${isQuote ? 'quote' : 'order'}`}
                </button>
              </form>
            </div>
            {!editable && !isPO && (
              <p className="mt-3 text-sm text-muted">
                The lines are fixed now. An invoice made from it starts as a draft you can change,
                for example to bill one stage.
              </p>
            )}
          </Panel>
        )}

        {derived.length > 0 && (
          <Panel
            title={isPO ? 'Bills for this order' : `Made from this ${isQuote ? 'quote' : 'order'}`}
          >
            {isOrder && (
              <p className="mb-3 text-sm">
                Invoiced so far: <strong>{formatGbp(invoicedSoFar)}</strong> of{' '}
                {formatGbp(doc.total)}
                {doc.total - invoicedSoFar > 0.005 &&
                  `, leaving ${formatGbp(Math.round((doc.total - invoicedSoFar) * 100) / 100)} to bill`}
                .
              </p>
            )}
            <DocumentTable docs={derived} today={today} showClient={false} showDue={isPO} />
          </Panel>
        )}

        {isInvoice && canWrite && doc.status !== 'paid' && doc.status !== 'void' && (
          <Panel title={doc.status === 'draft' ? 'Issue the invoice' : 'Payment'}>
            {!isAdmin ? (
              <p className="text-sm text-muted">An admin issues invoices and records payments.</p>
            ) : doc.status === 'draft' ? (
              <ActionForm action={issueInvoice} className="max-w-md space-y-4">
                <input type="hidden" name="id" value={id} />
                <TextInput
                  name="issue_date"
                  label="Invoice date"
                  type="date"
                  required
                  defaultValue={today}
                  hint={`Payment due ${settings.payment_terms_days} days later. It can't be edited after this.`}
                />
                <SubmitButton>Issue invoice</SubmitButton>
              </ActionForm>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                <ActionForm action={markInvoicePaid} className="space-y-4">
                  <input type="hidden" name="id" value={id} />
                  <TextInput
                    name="paid_on"
                    label="Date the money arrived"
                    type="date"
                    required
                    defaultValue={today}
                    hint={
                      doc.credits > 0
                        ? `Adds ${n2(doc.credits)} ${unit} to the client's balance.`
                        : undefined
                    }
                  />
                  <SubmitButton>Mark paid</SubmitButton>
                </ActionForm>
                <ActionForm action={voidInvoice} className="space-y-4">
                  <input type="hidden" name="id" value={id} />
                  <TextInput
                    name="void_reason"
                    label="Why it is being voided"
                    required
                    hint="Then raise a corrected invoice. Void it in the accounting system too if it was already sent there."
                  />
                  <button type="submit" className={dangerButton}>
                    Void invoice
                  </button>
                </ActionForm>
              </div>
            )}
          </Panel>
        )}

        {isBill && canWrite && doc.status !== 'paid' && doc.status !== 'void' && (
          <Panel title={doc.status === 'draft' ? 'Approve the bill' : 'Payment'}>
            {!isAdmin ? (
              <p className="text-sm text-muted">An admin approves bills and records payments.</p>
            ) : doc.status === 'draft' ? (
              <ActionForm action={approveBill} className="max-w-md space-y-4">
                <input type="hidden" name="id" value={id} />
                <p className="text-sm text-muted">
                  Check it matches the supplier&apos;s bill
                  {doc.due_date ? `, due ${formatPlainDate(doc.due_date)}` : ''}. Every line needs a
                  category. It can&apos;t be edited after this.
                </p>
                <SubmitButton>Approve bill</SubmitButton>
              </ActionForm>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                <ActionForm action={markBillPaid} className="space-y-4">
                  <input type="hidden" name="id" value={id} />
                  <TextInput
                    name="paid_on"
                    label="Date you paid it"
                    type="date"
                    required
                    defaultValue={today}
                  />
                  <SubmitButton>Mark paid</SubmitButton>
                </ActionForm>
                <ActionForm action={voidBill} className="space-y-4">
                  <input type="hidden" name="id" value={id} />
                  <TextInput
                    name="void_reason"
                    label="Why it is being voided"
                    required
                    hint="For example a duplicate, or the supplier sent a credit note. Void it in QuickBooks too if it was already exported."
                  />
                  <button type="submit" className={dangerButton}>
                    Void bill
                  </button>
                </ActionForm>
              </div>
            )}
          </Panel>
        )}

        {canWrite && doc.status === 'draft' && (
          <form action={deleteDocument}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="kind" value={doc.kind} />
            <button type="submit" className={dangerButton}>
              Delete this draft
            </button>
          </form>
        )}

        <p className="text-sm text-muted">
          <Link className={linkClass} href={`/organisations/${doc.organisation_id}`}>
            {doc.organisation?.name}
          </Link>
          {doc.engagement && (
            <>
              {' · '}
              <Link className={linkClass} href={`/engagements/${doc.engagement.id}`}>
                {doc.engagement.ref} {doc.engagement.title}
              </Link>
            </>
          )}
          {doc.credits > 0 && doc.status === 'paid' && (
            <>
              {' · '}
              <Link className={linkClass} href={`/organisations/${doc.organisation_id}/credits`}>
                {unit} balance
              </Link>
            </>
          )}
        </p>
      </div>
    </>
  );
}
