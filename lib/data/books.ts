import 'server-only';
import type { DocKind, DocStatus, VatCode } from '@/lib/books';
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
    .select('id, name, account_code, pl_group, archived, sort_order')
    .order('sort_order')
    .order('name');
  if (!includeArchived) q = q.eq('archived', false);
  return must(await q, 'expense categories');
}

const DOC_FIELDS =
  'id, kind, ref, status, title, issue_date, due_date, valid_until, follow_up_on, paid_on, void_reason, customer_reference, notes, organisation_id, contact_id, engagement_id, source_id, created_at, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(id, name, email, address, postcode), contact:contact!sales_document_tenant_id_contact_id_fkey(id, first_name, last_name, email), engagement:engagement!sales_document_tenant_id_engagement_id_fkey(id, ref, title)';

export type DocumentRow = Awaited<ReturnType<typeof loadDocuments>>[number];

/** Quotes or invoices with their totals, newest first. */
export async function loadDocuments(
  kind: DocKind,
  filter: { organisationId?: string; engagementId?: string; sourceId?: string } = {},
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
  if (filter.sourceId) q = q.eq('source_id', filter.sourceId);
  const docs = must(await q, `${kind}s`);
  const totals = await loadTotals(docs.map((d) => d.id));
  return docs.map((d) => ({
    ...d,
    status: d.status as DocStatus,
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
    status: doc.status as DocStatus,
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
      'id, spent_on, supplier, description, net, vat, total, paid_by, rechargeable, receipt_url, category_id, engagement_id, category:expense_category!expense_tenant_id_category_id_fkey(name, account_code, pl_group), engagement:engagement!expense_tenant_id_engagement_id_fkey(id, ref, title)',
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

/** Lines of issued and paid invoices dated between two days, for the profit and loss. */
export async function loadInvoiceLines(from: string, to: string) {
  const supabase = await supabaseServer();
  const docs = must(
    await supabase
      .from('sales_document')
      .select('id, issue_date')
      .eq('kind', 'invoice')
      .in('status', ['issued', 'paid'])
      .gte('issue_date', from)
      .lte('issue_date', to)
      .limit(5000),
    'invoices',
  );
  const dates = new Map(docs.map((d) => [d.id, d.issue_date!]));
  const out: { issue_date: string; net: number; is_credits: boolean }[] = [];
  const ids = [...dates.keys()];
  for (let i = 0; i < ids.length; i += 200) {
    const lines = must(
      await supabase
        .from('sales_line')
        .select('document_id, net, is_credits')
        .in('document_id', ids.slice(i, i + 200)),
      'invoice lines',
    );
    for (const l of lines)
      out.push({
        issue_date: dates.get(l.document_id)!,
        net: num(l.net),
        is_credits: l.is_credits,
      });
  }
  return out;
}

/**
 * Lines of approved and paid supplier bills dated between two days, with their expense category,
 * for the profit and loss (costs by bill date, like expenses by the day spent).
 */
export async function loadBillLines(from: string, to: string) {
  const supabase = await supabaseServer();
  const docs = must(
    await supabase
      .from('sales_document')
      .select('id, issue_date')
      .eq('kind', 'bill')
      .in('status', ['approved', 'paid'])
      .gte('issue_date', from)
      .lte('issue_date', to)
      .limit(5000),
    'bills',
  );
  const dates = new Map(docs.map((d) => [d.id, d.issue_date!]));
  const ids = [...dates.keys()];
  const out: { spent_on: string; net: number; vat: number; category: string; pl_group: string }[] =
    [];
  for (let i = 0; i < ids.length; i += 200) {
    const lines = must(
      await supabase
        .from('sales_line')
        .select(
          'document_id, net, vat, category:expense_category!sales_line_category_fkey(name, pl_group)',
        )
        .in('document_id', ids.slice(i, i + 200)),
      'bill lines',
    );
    for (const l of lines)
      out.push({
        spent_on: dates.get(l.document_id)!,
        net: num(l.net),
        vat: num(l.vat),
        category: l.category?.name ?? 'Other',
        pl_group: l.category?.pl_group ?? 'other',
      });
  }
  return out;
}

/** Expense categories as dropdown choices for purchase lines (current ones only). */
export type ServiceItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  unit: string | null;
  unit_price: number;
  vat_code: VatCode;
  archived: boolean;
};

/** The price list of service codes, by code. Hidden codes only when asked for. */
export async function loadServiceItems(includeArchived = false): Promise<ServiceItem[]> {
  const supabase = await supabaseServer();
  let q = supabase
    .from('service_item')
    .select('id, code, name, description, unit, unit_price, vat_code, archived')
    .order('sort_order')
    .order('code');
  if (!includeArchived) q = q.eq('archived', false);
  return must(await q, 'service codes').map((s) => ({
    ...s,
    unit_price: num(s.unit_price),
    vat_code: s.vat_code as VatCode,
  }));
}

export async function categoryOptions() {
  const rows = await loadExpenseCategories();
  return rows.map((c) => ({ value: c.id, label: c.name }));
}
