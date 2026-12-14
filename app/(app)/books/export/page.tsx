import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Empty, linkClass, PageHeader, Panel, primaryButton, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadBooksSetting } from '@/lib/data/books';
import { exportFiles, isSystem, pendingForExport, type System } from '@/lib/data/books-export';
import { isUuid, must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { createExport } from './actions';

type Props = { searchParams: Promise<{ system?: string; batch?: string; problem?: string }> };

export const metadata = { title: 'Send to accounts · IronBridge HQ' };

const PROBLEM: Record<string, string> = {
  nothing: 'Everything has already been sent. Nothing new to export.',
  failed: "We couldn't record the export. Try again in a moment.",
  admin: 'Only an admin can send the books to the accounting system.',
};

const STEPS: Record<System, { invoices: string; bills: string }> = {
  xero: {
    invoices:
      'In Xero: Business, then Invoices, then Import. Choose the invoices file, then check the preview and import.',
    bills:
      'In Xero: Business, then Bills to pay, then Import. Choose the bills file, then check the preview and import.',
  },
  quickbooks: {
    invoices:
      'In QuickBooks: the gear icon, then Import data, then Invoices. Upload the invoices file, choose the date format DD/MM/YYYY and match the VAT codes when asked.',
    bills:
      'In QuickBooks: the gear icon, then Import data, then Bills. Upload the bills file, choose DD/MM/YYYY and match the columns and VAT codes when asked.',
  },
};

export default async function ExportPage({ searchParams }: Props) {
  const session = await requireSession('/books/export');
  if (session.role !== 'admin') redirect('/books');
  const params = await searchParams;
  const settings = await loadBooksSetting();
  const chosen = isSystem(settings.accounting_system) ? settings.accounting_system : null;
  const system: System | null = isSystem(params.system) ? params.system : chosen;
  const batchFiles = system && isUuid(params.batch) ? await exportFiles(params.batch) : null;
  const pending = system ? await pendingForExport(system) : null;
  const history = system
    ? must(
        await (
          await supabaseServer()
        )
          .from('books_sync')
          .select('batch_id, record_type, created_at')
          .eq('system', system)
          .order('created_at', { ascending: false })
          .limit(2000),
        'export history',
      )
    : [];
  const batches = [...new Map(history.map((h) => [h.batch_id, h.created_at])).entries()].map(
    ([id, at]) => ({
      id,
      at,
      invoices: history.filter((h) => h.batch_id === id && h.record_type === 'invoice').length,
      expenses: history.filter((h) => h.batch_id === id && h.record_type === 'expense').length,
      bills: history.filter((h) => h.batch_id === id && h.record_type === 'bill').length,
    }),
  );

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/books">
          Books
        </Link>
      </nav>
      <PageHeader title="Send to accounts" eyebrow={system ? label(system) : undefined} />
      <p className="mb-6 max-w-3xl text-sm text-muted">
        Your accounting system holds the real books. This makes import files of every issued
        invoice, approved supplier bill and expense not sent before, and remembers what went, so
        nothing is sent twice. Payments are matched in the accounting system from the bank feed.
        {!chosen &&
          ' The accounting system has not been chosen yet (Settings, then Books), so pick one below to try it.'}
      </p>
      <nav aria-label="Accounting system" className="mb-6 flex flex-wrap gap-2">
        {(['xero', 'quickbooks'] as const).map((s) => (
          <Link
            key={s}
            href={`/books/export?system=${s}`}
            aria-current={s === system ? 'page' : undefined}
            className={s === system ? primaryButton : quietButton}
          >
            {label(s)}
          </Link>
        ))}
      </nav>

      {params.problem && PROBLEM[params.problem] && (
        <p role="alert" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {PROBLEM[params.problem]}
        </p>
      )}

      {system && batchFiles && params.batch && (
        <div className="mb-6">
          <Panel title="Your files are ready">
            <ol className="list-decimal space-y-3 pl-5 text-sm">
              {batchFiles.invoiceCount > 0 && (
                <li>
                  <a className={linkClass} href={`/books/export/${params.batch}?file=invoices`}>
                    Download the invoices file
                  </a>{' '}
                  ({batchFiles.invoiceCount}). {STEPS[system].invoices}
                </li>
              )}
              {batchFiles.expenseCount + batchFiles.billCount > 0 && (
                <li>
                  <a className={linkClass} href={`/books/export/${params.batch}?file=expenses`}>
                    Download the bills file
                  </a>{' '}
                  ({batchFiles.billCount > 0 ? `${batchFiles.billCount} supplier bills, ` : ''}
                  {batchFiles.expenseCount} expenses). {STEPS[system].bills}
                </li>
              )}
            </ol>
          </Panel>
        </div>
      )}

      {system && pending && (
        <div className="mb-6">
          <Panel title="Not sent yet">
            {pending.invoices.length === 0 &&
            pending.expenses.length === 0 &&
            pending.bills.length === 0 ? (
              <Empty>Everything is up to date.</Empty>
            ) : (
              <>
                <p className="mb-4 text-sm">
                  {pending.invoices.length} {pending.invoices.length === 1 ? 'invoice' : 'invoices'}{' '}
                  ({pending.invoices.map((i) => i.ref).join(', ') || 'none'}),{' '}
                  {pending.bills.length} supplier {pending.bills.length === 1 ? 'bill' : 'bills'}
                  {pending.bills.length > 0 &&
                    ` (${pending.bills.map((b) => b.ref).join(', ')})`}{' '}
                  and {pending.expenses.length}{' '}
                  {pending.expenses.length === 1 ? 'expense' : 'expenses'}.
                </p>
                <form action={createExport}>
                  <input type="hidden" name="system" value={system} />
                  <button type="submit" className={primaryButton}>
                    Make the {label(system)} import files
                  </button>
                </form>
              </>
            )}
            {pending.voidedAfterSending.length > 0 && (
              <p
                role="alert"
                className="mt-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron"
              >
                Voided after they were sent, so void these in {label(system)} by hand too:{' '}
                {pending.voidedAfterSending.map((i) => i.ref).join(', ')}.
              </p>
            )}
          </Panel>
        </div>
      )}

      {system && (
        <Panel title="Earlier exports">
          {batches.length === 0 ? (
            <Empty>None yet.</Empty>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {batches.map((b) => (
                <li key={b.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    {formatDate(b.at)} at {formatTime(b.at)}: {b.invoices} invoices, {b.bills}{' '}
                    supplier bills, {b.expenses} expenses
                  </span>
                  <span className="flex gap-3">
                    {b.invoices > 0 && (
                      <a className={linkClass} href={`/books/export/${b.id}?file=invoices`}>
                        Invoices file
                      </a>
                    )}
                    {b.expenses + b.bills > 0 && (
                      <a className={linkClass} href={`/books/export/${b.id}?file=expenses`}>
                        Bills file
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
