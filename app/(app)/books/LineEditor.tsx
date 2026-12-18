'use client';

import { useActionState, useEffect, useState } from 'react';
import { useFieldErrors, useTypedValue } from '@/components/ActionForm';
import { fieldClass, primaryButton, quietButton } from '@/components/ui';
import { lineAmounts, VAT_LABEL, type VatCode } from '@/lib/books';
import type { FormState } from '@/lib/schemas';

export type EditableLine = {
  id?: string;
  description: string;
  quantity: string;
  unit_price: string;
  vat_code: VatCode;
  /** Purchase orders and bills: the expense category (accounting account). */
  category_id?: string | null;
  /** Quotes, orders and invoices: the service code the line was filled from. */
  service_item_id?: string | null;
};

export type CategoryOption = { value: string; label: string };
export type ServiceOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  unit: string | null;
  unit_price: number;
  vat_code: VatCode;
};

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

const gbp = (n: number) =>
  n.toLocaleString('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2 });
const toNumber = (v: string) => {
  const n = Number(v.replace(/[£,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const blank = (vat: VatCode): EditableLine => ({
  description: '',
  quantity: '1',
  unit_price: '',
  vat_code: vat,
});

function restore(typed: string | null): EditableLine[] | null {
  if (!typed) return null;
  try {
    const rows = JSON.parse(typed) as EditableLine[];
    return Array.isArray(rows) && rows.length ? rows : null;
  } catch {
    return null;
  }
}

/**
 * The rows of a quote, order or invoice, edited like a spreadsheet: type in the rows, add,
 * remove or reorder them, and see the totals change. Sends them as one hidden "lines" field, so
 * it works inside any form: the line editor on a document, or the form that creates one. The
 * database still checks every line and works out the amounts itself.
 */
export function LineRows({
  initial,
  vatOn,
  onChange,
  errors,
  categories,
  services,
}: {
  initial: EditableLine[];
  vatOn: boolean;
  onChange?: () => void;
  errors?: Record<string, string>;
  /** Given for purchase orders and bills: each line then has an expense category. */
  categories?: CategoryOption[];
  /** Given for sales documents: picking a service code fills in the line. */
  services?: ServiceOption[];
}) {
  const defaultVat: VatCode = vatOn ? 'standard' : 'none';
  const typed = restore(useTypedValue('lines'));
  const [rows, setRows] = useState<EditableLine[]>(
    typed ?? (initial.length ? initial : [blank(defaultVat)]),
  );
  const formErrors = useFieldErrors();
  const changed = (next: (r: EditableLine[]) => EditableLine[]) => {
    setRows(next);
    onChange?.();
  };
  const set = (i: number, patch: Partial<EditableLine>) =>
    changed((r) => r.map((row, n) => (n === i ? { ...row, ...patch } : row)));
  const pick = (i: number, id: string) => {
    const s = services?.find((x) => x.id === id);
    if (!s) return set(i, { service_item_id: null });
    set(i, {
      service_item_id: s.id,
      description: s.description ? `${s.name}\n${s.description}` : s.name,
      unit_price: String(s.unit_price),
      vat_code: vatOn ? s.vat_code : 'none',
    });
  };
  const add = () => changed((r) => [...r, blank(defaultVat)]);
  const remove = (i: number) =>
    changed((r) => (r.length === 1 ? [blank(defaultVat)] : r.filter((_, n) => n !== i)));
  const move = (i: number, by: -1 | 1) =>
    changed((r) => {
      const j = i + by;
      if (j < 0 || j >= r.length) return r;
      const next = [...r];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  const amounts = rows.map((r) =>
    lineAmounts(toNumber(r.quantity), toNumber(r.unit_price), r.vat_code),
  );
  const sum = (f: (a: { net: number; vat: number }) => number) =>
    amounts.reduce((s, a) => s + Math.round(f(a) * 100), 0) / 100;
  const net = sum((a) => a.net);
  const vat = sum((a) => a.vat);
  const total = Math.round((net + vat) * 100) / 100;

  // Rows left completely empty are ignored when saving.
  const filled = rows.filter((r) => r.description.trim() || r.unit_price.trim());
  const iconButton =
    'inline-flex min-h-9 min-w-9 items-center justify-center rounded-full text-base disabled:opacity-30';

  return (
    <div>
      <input type="hidden" name="lines" value={JSON.stringify(filled)} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="border-b border-line text-left text-xs text-muted uppercase">
            <tr>
              <th className="py-2 pr-2">Description</th>
              <th className="w-24 py-2 pr-2 text-right">Qty</th>
              <th className="w-32 py-2 pr-2 text-right">Price each (£)</th>
              {vatOn && <th className="w-36 py-2 pr-2">VAT</th>}
              <th className="w-28 py-2 text-right">Amount</th>
              <th className="w-32 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const error = errors?.[`line_${i}`] ?? formErrors[`line_${i}`];
              return (
                <tr key={i} className="align-top">
                  <td className="py-1.5 pr-2">
                    {services && services.length > 0 && (
                      <select
                        aria-label={`Line ${i + 1} service code`}
                        value={r.service_item_id ?? ''}
                        onChange={(e) => pick(i, e.target.value)}
                        className={`${fieldClass} mt-0 mb-1`}
                      >
                        <option value="">Service code (optional)</option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name} ({gbp(s.unit_price)}
                            {s.unit ? ` per ${s.unit}` : ''})
                          </option>
                        ))}
                      </select>
                    )}
                    <textarea
                      aria-label={`Line ${i + 1} description`}
                      rows={Math.min(4, r.description.split('\n').length)}
                      value={r.description}
                      onChange={(e) => set(i, { description: e.target.value })}
                      placeholder={categories ? 'What you are buying' : "What you'll do or supply"}
                      className={`${fieldClass} mt-0 min-h-11 resize-y py-2`}
                    />
                    {categories && (
                      <select
                        aria-label={`Line ${i + 1} category`}
                        value={r.category_id ?? ''}
                        onChange={(e) => set(i, { category_id: e.target.value || null })}
                        className={`${fieldClass} mt-1`}
                      >
                        <option value="">Category (needed to approve a bill)</option>
                        {categories.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {error && <p className="mt-1 text-xs text-iron">{error}</p>}
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      aria-label={`Line ${i + 1} quantity`}
                      inputMode="decimal"
                      value={r.quantity}
                      onChange={(e) => set(i, { quantity: e.target.value })}
                      className={`${fieldClass} mt-0 text-right`}
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      aria-label={`Line ${i + 1} price each`}
                      inputMode="decimal"
                      value={r.unit_price}
                      onChange={(e) => set(i, { unit_price: e.target.value })}
                      placeholder="0.00"
                      className={`${fieldClass} mt-0 text-right`}
                    />
                  </td>
                  {vatOn && (
                    <td className="py-1.5 pr-2">
                      <select
                        aria-label={`Line ${i + 1} VAT`}
                        value={r.vat_code}
                        onChange={(e) => set(i, { vat_code: e.target.value as VatCode })}
                        className={`${fieldClass} mt-0`}
                      >
                        {(Object.keys(VAT_LABEL) as VatCode[]).map((c) => (
                          <option key={c} value={c}>
                            {VAT_LABEL[c]}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="py-1.5 pt-4 text-right tabular-nums">{gbp(amounts[i]!.net)}</td>
                  <td className="py-1.5 pt-2 pl-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      aria-label={`Move line ${i + 1} up`}
                      className={`${iconButton} text-muted hover:bg-paper hover:text-charcoal`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={i === rows.length - 1}
                      aria-label={`Move line ${i + 1} down`}
                      className={`${iconButton} text-muted hover:bg-paper hover:text-charcoal`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      aria-label={`Remove line ${i + 1}`}
                      className={`${iconButton} text-iron hover:bg-iron-soft`}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <button type="button" onClick={add} className={quietButton}>
          + Add a line
        </button>
        <dl className="w-full max-w-xs space-y-1 text-sm">
          {vatOn && (
            <>
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{gbp(net)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>VAT</dt>
                <dd className="tabular-nums">{gbp(vat)}</dd>
              </div>
            </>
          )}
          <div className="flex justify-between border-t border-line pt-2 font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{gbp(total)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

/** The line editor on a draft document's own page: the rows plus one "Save lines" button. */
export function LineEditor({
  documentId,
  initial,
  vatOn,
  action,
  categories,
  services,
}: {
  documentId: string;
  initial: EditableLine[];
  vatOn: boolean;
  action: Action;
  categories?: CategoryOption[];
  services?: ServiceOption[];
}) {
  const [dirty, setDirty] = useState(false);
  const [state, act, pending] = useActionState(action, null);

  // A warning before leaving the page with lines typed but not saved.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return (
    <form action={act} noValidate className="print:hidden">
      <input type="hidden" name="document_id" value={documentId} />
      <LineRows
        initial={initial}
        vatOn={vatOn}
        onChange={() => setDirty(true)}
        errors={state?.fieldErrors}
        categories={categories}
        services={services}
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? 'Saving…' : 'Save lines'}
        </button>
        {dirty && !pending && <p className="text-sm text-amber">Changes not saved yet.</p>}
        {state?.error && (
          <p role="alert" className="text-sm text-iron">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
