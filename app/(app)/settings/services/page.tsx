import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Checkbox, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { VAT_CODES, VAT_LABEL } from '@/lib/books';
import { loadBooksSetting, loadServiceItems } from '@/lib/data/books';
import { formatGbp } from '@/lib/money';
import { saveServiceItem } from './actions';

type Props = { searchParams: Promise<{ saved?: string; item?: string }> };

export const metadata = { title: 'Service codes · IronBridge HQ' };

export default async function ServiceCodesPage({ searchParams }: Props) {
  const session = await requireSession('/settings/services');
  if (session.role !== 'admin') redirect('/home');
  const { saved, item } = await searchParams;
  const [items, settings] = await Promise.all([loadServiceItems(true), loadBooksSetting()]);
  const editing = items.find((i) => i.id === item);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/settings">
          Settings
        </Link>
      </nav>
      <PageHeader title="Service codes and prices" />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Service code saved.
        </p>
      )}
      <div className="space-y-6">
        <Panel title="Your price list">
          <p className="mb-4 max-w-2xl text-sm text-muted">
            Pick a code on any quote, sales order or invoice line and it fills in the description,
            price and VAT, which you can still change on that line. Hide a code rather than delete
            it, so older documents keep it.
          </p>
          {items.length === 0 ? (
            <p className="mb-6 text-sm text-muted">
              No codes yet. Add your first below, for example DR for a day rate.
            </p>
          ) : (
            <div className="mb-6 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="text-left text-xs text-muted uppercase">
                  <tr>
                    <th className="py-2 pr-2">Code</th>
                    <th className="py-2 pr-2">Service</th>
                    <th className="py-2 pr-2 text-right">Price</th>
                    <th className="py-2 pr-2">Per</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((i) => (
                    <tr key={i.id} className={i.archived ? 'text-muted' : ''}>
                      <td className="py-2 pr-2 font-semibold">{i.code}</td>
                      <td className="py-2 pr-2">
                        {i.name}
                        {i.archived ? ' (hidden)' : ''}
                        {i.description && (
                          <span className="block text-xs text-muted">{i.description}</span>
                        )}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {formatGbp(i.unit_price)}
                      </td>
                      <td className="py-2 pr-2">{i.unit ?? ''}</td>
                      <td className="py-2 text-right">
                        <Link
                          className={linkClass}
                          href={`/settings/services?item=${i.id}#service-form`}
                        >
                          Change
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div id="service-form">
            <h3 className="mb-2 font-display font-semibold">
              {editing ? `Change ${editing.code}` : 'Add a service code'}
            </h3>
            <ActionForm
              key={editing?.id ?? 'new'}
              action={saveServiceItem}
              className="max-w-2xl space-y-4"
            >
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
                <TextInput
                  name="code"
                  label="Code"
                  required
                  defaultValue={editing?.code}
                  hint="e.g. DR or FORGE"
                />
                <TextInput
                  name="name"
                  label="Name"
                  required
                  defaultValue={editing?.name}
                  hint="Shown on the line, e.g. Consultancy day rate"
                />
              </div>
              <TextInput
                name="description"
                label="More detail (optional)"
                defaultValue={editing?.description}
                hint="Added under the name on the line, e.g. what is included"
              />
              <div className="grid gap-4 sm:grid-cols-3">
                <TextInput
                  name="unit_price"
                  label="Price (£, before VAT)"
                  required
                  inputMode="decimal"
                  defaultValue={editing ? String(editing.unit_price) : undefined}
                />
                <TextInput
                  name="unit"
                  label="Per"
                  defaultValue={editing?.unit}
                  hint="e.g. day or hour. Leave empty for a fixed price"
                />
                {settings.vat_registered ? (
                  <Select
                    name="vat_code"
                    label="VAT"
                    options={VAT_CODES.map((c) => ({ value: c, label: VAT_LABEL[c] }))}
                    defaultValue={editing?.vat_code ?? 'standard'}
                  />
                ) : (
                  <input type="hidden" name="vat_code" value={editing?.vat_code ?? 'standard'} />
                )}
              </div>
              {editing && (
                <Checkbox
                  name="archived"
                  label="Hide this code from new lines"
                  defaultChecked={editing.archived}
                />
              )}
              <SubmitButton>{editing ? 'Save code' : 'Add code'}</SubmitButton>
            </ActionForm>
          </div>
        </Panel>
      </div>
    </>
  );
}
