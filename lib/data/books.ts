import 'server-only';
import type { InvoiceStatus, QuoteStatus, VatCode } from '@/lib/books';
import type { Database } from '@/lib/database.types';
import { supabaseServer } from '@/lib/supabase/server';
import { must } from './db';

export type BooksSetting = Database['public']['Tables']['books_setting']['Row'];
export type SalesLine = Omit<
  Database['public']['Tables']['sales_line']['Row'],
  'quantity' | 'unit_price' | 'net' | 'vat' | 'vat_code'
> & { quantity: number; unit_price: number; net: number; vat: number; vat_code: VatCode };

const num = (v: number | string | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

/** The tenant's book settings (seeded for every tenant). */
export async function loadBooksSetting(): Promise<BooksSetting> {
  const supabase = await supabaseServer();
  const row = must(await supabase.from('books_setting').select('*').maybeSingle(), 'book settings');
  if (!row) throw new Error('Book settings are missing');
  return row;
}

export async function loadExpenseCategories(includeArchived = false) {
  const supabase = await supabaseServer();
  let q = supabase
    .from('expense_category')
    .select('id, name, account_code, archived, sort_order')
    .order('sort_order')
    .order('name');
  if (!includeArchived) q = q.eq('archived', false);
  return must(await q, 'expense categories');
}

const DOC_FIELDS =
  'id, kind, ref, status, title, issue_date, due_date, valid_until, paid_on, void_reason, customer_reference, notes, organisation_id, contact_id, engagement_id, quote_id, created_at, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(id, name, email, address, postcode), contact:contact!sales_document_tenant_id_contact_id_fkey(id, first_name, last_name, email), engagement:engagement!sales_document_tenant_id_engagement_id_fkey(id, ref, title)';

export type DocumentRow = Awaited<ReturnType<typeof loadDocuments>>[number];

/** Quotes or invoices with their totals, newest first. */
export async function loadDocuments(
  kind: 'quote' | 'invoice',
  filter: { organisationId?: string; engagementId?: string } = {},
) {
  const supabase = await supabaseServer();
  let q = supabase
    .from('sales_document')
    .select(DOC_FIELDS)
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (filter.organisationId) q = q.eq('organisation_id', filter.organisationId);
  if (filter.engagementId) q = q.eq('engagement_id', filter.engagementId);
  const docs = must(await q, kind === 'quote' ? 'quotes' : 'invoices');
  const totals = await loadTotals(docs.map((d) => d.id));
  return docs.map((d) => ({
    ...d,
    status: d.status as InvoiceStatus | QuoteStatus,
    ...(totals.get(d.id) ?? { net: 0, vat: 0, total: 0, credits: 0 }),
  }));
}

async function loadTotals(ids: string[]) {
  const out = new Map<string, { net: number; vat: number; total: number; credits: number }>();
  if (ids.length === 0) return out;
  const supabase = await supabaseServer();
  // In chunks, so a long list never makes an over-long address.
  for (let i = 0; i < ids.length; i += 200) {
    const rows = must(
      await supabase
        .from('sales_document_total')
        .select('document_id, net, vat, total, credits')
        .in('document_id', ids.slice(i, i + 200)),
      'totals',
    );
    for (const r of rows)
      if (r.document_id)
        out.set(r.document_id, {
          net: num(r.net),
          vat: num(r.vat),
          total: num(r.total),
          credits: num(r.credits),
        });
  }
  return out;
}

/** One quote or invoice with its lines and totals, or null. */
export async function loadDocument(id: string) {
  const supabase = await supabaseServer();
  const doc = must(
    await supabase.from('sales_document').select(DOC_FIELDS).eq('id', id).maybeSingle(),
    'document',
  );
  if (!doc) return null;
  const lines = must(
    await supabase
      .from('sales_line')
      .select('*')
      .eq('document_id', id)
      .order('position')
      .order('created_at'),
    'lines',
  ).map((l): SalesLine => ({
    ...l,
    quantity: num(l.quantity),
    unit_price: num(l.unit_price),
    net: num(l.net),
    vat: num(l.vat),
    vat_code: l.vat_code as VatCode,
  }));
  const net = lines.reduce((s, l) => s + Math.round(l.net * 100), 0) / 100;
  const vat = lines.reduce((s, l) => s + Math.round(l.vat * 100), 0) / 100;
  const credits = lines.filter((l) => l.is_credits).reduce((s, l) => s + l.quantity, 0);
  return {
    ...doc,
    status: doc.status as InvoiceStatus | QuoteStatus,
    lines,
    net,
    vat,
    total: Math.round((net + vat) * 100) / 100,
    credits,
  };
}

export type ExpenseRow = Awaited<ReturnType<typeof loadExpenses>>[number];

export async function loadExpenses(filter: { engagementId?: string; from?: string } = {}) {
  const supabase = await supabaseServer();
  let q = supabase
    .from('expense')
    .select(
      'id, spent_on, supplier, description, net, vat, total, paid_by, rechargeable, receipt_url, category_id, engagement_id, category:expense_category!expense_tenant_id_category_id_fkey(name, account_code), engagement:engagement!expense_tenant_id_engagement_id_fkey(id, ref, title)',
    )
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(2000);
  if (filter.engagementId) q = q.eq('engagement_id', filter.engagementId);
  if (filter.from) q = q.gte('spent_on', filter.from);
  return must(await q, 'expenses').map((e) => ({
    ...e,
    net: num(e.net),
    vat: num(e.vat),
    total: num(e.total),
  }));
}

/** Ids already sent to the given accounting system. */
export async function loadSyncedIds(system: 'xero' | 'quickbooks') {
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('books_sync')
      .select('record_type, record_id')
      .eq('system', system)
      .limit(10000),
    'export history',
  );
  return {
    invoices: new Set(rows.filter((r) => r.record_type === 'invoice').map((r) => r.record_id)),
    expenses: new Set(rows.filter((r) => r.record_type === 'expense').map((r) => r.record_id)),
  };
}
