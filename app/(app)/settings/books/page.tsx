import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ActionForm,
  Checkbox,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from '@/components/ActionForm';
import { linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { PL_GROUP_LABEL, PL_GROUPS, type PlGroup } from '@/lib/books';
import { loadBooksSetting, loadExpenseCategories } from '@/lib/data/books';
import { saveBooksSetting, saveCategory } from './actions';
import { SettingsTabs } from '@/components/RecordTabs';

type Props = { searchParams: Promise<{ saved?: string; category?: string }> };

export const metadata = { title: 'Book settings · IronBridge CRM' };

export default async function BooksSettingsPage({ searchParams }: Props) {
  const session = await requireSession('/settings/books');
  if (session.role !== 'admin') redirect('/home');
  const { saved, category } = await searchParams;
  const [s, categories] = await Promise.all([loadBooksSetting(), loadExpenseCategories(true)]);
  const editing = categories.find((c) => c.id === category);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/settings">
          Settings
        </Link>
      </nav>
      <PageHeader title="Book settings" />
      <SettingsTabs current="books" />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Saved.
        </p>
      )}
      <div className="space-y-6">
        <Panel title="On quotes and invoices">
          <ActionForm action={saveBooksSetting} className="max-w-2xl space-y-4">
            <TextInput
              name="legal_name"
              label="Company name"
              required
              defaultValue={s.legal_name}
            />
            <TextArea name="address" label="Registered address" defaultValue={s.address} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                name="company_number"
                label="Company number"
                defaultValue={s.company_number}
                hint="From Companies House once incorporated"
              />
              <TextInput name="email" label="Accounts email" type="email" defaultValue={s.email} />
            </div>
            <Checkbox
              name="vat_registered"
              label="The company is VAT registered"
              defaultChecked={s.vat_registered}
              hint="Turn on once HMRC confirms the registration. Quotes, invoices and expenses then show VAT."
            />
            <TextInput name="vat_number" label="VAT number" defaultValue={s.vat_number} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                name="payment_terms_days"
                label="Invoices due after (days)"
                required
                inputMode="numeric"
                defaultValue={s.payment_terms_days}
              />
              <TextInput
                name="quote_valid_days"
                label="Quotes valid for (days)"
                required
                inputMode="numeric"
                defaultValue={s.quote_valid_days}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput name="bank_name" label="Bank" defaultValue={s.bank_name} />
              <TextInput
                name="bank_account_name"
                label="Account name"
                defaultValue={s.bank_account_name}
              />
              <TextInput
                name="bank_sort_code"
                label="Sort code"
                defaultValue={s.bank_sort_code}
                hint="Printed on invoices so clients can pay"
              />
              <TextInput
                name="bank_account_number"
                label="Account number"
                inputMode="numeric"
                defaultValue={s.bank_account_number}
              />
            </div>
            <TextArea
              name="invoice_note"
              label="Note at the foot of every invoice"
              defaultValue={s.invoice_note}
            />
            <h3 className="pt-2 font-display font-semibold">Accounting system</h3>
            <Select
              name="accounting_system"
              label="Accounting system"
              options={[
                { value: 'none', label: 'Not chosen yet' },
                { value: 'xero', label: 'Xero' },
                { value: 'quickbooks', label: 'QuickBooks' },
              ]}
              defaultValue={s.accounting_system}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                name="sales_account_code"
                label="Invoiced work goes to"
                required
                defaultValue={s.sales_account_code}
                hint="QuickBooks: the product or service name (set to post to 4000 Consultancy fees). Xero: an account code."
              />
              <TextInput
                name="credits_account_code"
                label="Ingot packs go to"
                required
                defaultValue={s.credits_account_code}
                hint="QuickBooks: the product or service name (set to post to 2300 Deferred income). Xero: an account code."
              />
            </div>
            <SubmitButton>Save settings</SubmitButton>
          </ActionForm>
        </Panel>

        <Panel title="Expense categories">
          <p className="mb-4 max-w-2xl text-sm text-muted">
            Each category carries the QuickBooks account it goes to, from the draft chart of
            accounts, and the profit and loss heading it sits under. Hide a category rather than
            delete it, so older expenses keep it.
          </p>
          <table className="mb-6 w-full max-w-2xl text-sm">
            <thead className="text-left text-xs text-muted uppercase">
              <tr>
                <th className="py-2 pr-2">Category</th>
                <th className="py-2 pr-2">Account</th>
                <th className="py-2 pr-2">Heading</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {categories.map((c) => (
                <tr key={c.id} className={c.archived ? 'text-muted' : ''}>
                  <td className="py-2 pr-2">
                    {c.name}
                    {c.archived ? ' (hidden)' : ''}
                  </td>
                  <td className="py-2 pr-2">{c.account_code}</td>
                  <td className="py-2 pr-2">{PL_GROUP_LABEL[c.pl_group as PlGroup]}</td>
                  <td className="py-2 text-right">
                    <Link
                      className={linkClass}
                      href={`/settings/books?category=${c.id}#category-form`}
                    >
                      Change
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div id="category-form">
            <h3 className="mb-2 font-display font-semibold">
              {editing ? `Change "${editing.name}"` : 'Add a category'}
            </h3>
            <ActionForm
              key={editing?.id ?? 'new'}
              action={saveCategory}
              className="max-w-2xl space-y-4"
            >
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput name="name" label="Name" required defaultValue={editing?.name} />
                <TextInput
                  name="account_code"
                  label="Account"
                  required
                  defaultValue={editing?.account_code}
                />
              </div>
              <Select
                name="pl_group"
                label="Profit and loss heading"
                options={PL_GROUPS.map((g) => ({ value: g, label: PL_GROUP_LABEL[g] }))}
                defaultValue={editing?.pl_group ?? 'other'}
              />
              {editing && (
                <Checkbox
                  name="archived"
                  label="Hide this category from new expenses"
                  defaultChecked={editing.archived}
                />
              )}
              <SubmitButton>{editing ? 'Save category' : 'Add category'}</SubmitButton>
            </ActionForm>
          </div>
        </Panel>
      </div>
    </>
  );
}
