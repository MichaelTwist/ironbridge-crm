'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { DOC_STATUSES } from '@/lib/books';
import { creditPackDescription } from '@/lib/credits';
import { loadBooksSetting } from '@/lib/data/books';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import {
  creditPackSchema,
  fieldErrors,
  formObject,
  issueInvoiceSchema,
  paidInvoiceSchema,
  salesDocumentSchema,
  salesLineSchema,
  voidInvoiceSchema,
  type FormState,
} from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const ADMIN_ONLY = 'Only an admin can issue, pay or void an invoice.';

function done(id: string, flash?: string): never {
  revalidatePath('/books', 'layout');
  redirect(`/books/${id}${flash ? `?saved=${flash}` : ''}`);
}

/** Creates or updates a quote's or invoice's heading details. */
export async function saveDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = salesDocumentSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const { kind, ...values } = parsed.data;
  const supabase = await supabaseServer();
  if (raw.id) {
    if (!isUuid(raw.id)) return { error: 'That record no longer exists.' };
    const { error } = await supabase.from('sales_document').update(values).eq('id', raw.id);
    if (error) return { ...dbErrorState(error, kind), values: raw };
    done(raw.id, 'details');
  }
  const { data, error } = await supabase
    .from('sales_document')
    .insert({
      ...values,
      kind,
      tenant_id: session.tenantId,
      // An invoice's dates are set when it is issued.
      ...(kind === 'invoice' ? { issue_date: null, due_date: null } : {}),
    })
    .select('id')
    .single();
  if (error) return { ...dbErrorState(error, kind), values: raw };
  done(data.id);
}

export async function deleteDocument(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const k = formData.get('kind');
  const kind = k === 'quote' ? 'quotes' : k === 'order' ? 'orders' : 'invoices';
  if (!isUuid(id)) redirect('/books');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('sales_document').delete().eq('id', id);
  if (error) redirect(`/books/${id}?problem=delete`);
  revalidatePath('/books', 'layout');
  redirect(`/books/${kind}?saved=deleted`);
}

/** Adds a line, or saves changes to one. */
export async function saveLine(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const documentId = raw.document_id;
  if (!isUuid(documentId)) return { error: 'That document no longer exists.' };
  const settings = await loadBooksSetting();
  const parsed = salesLineSchema.safeParse({
    ...raw,
    vat_code: settings.vat_registered ? raw.vat_code : 'none',
  });
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  if (raw.id) {
    if (!isUuid(raw.id)) return { error: 'That line no longer exists.' };
    const { error } = await supabase.from('sales_line').update(parsed.data).eq('id', raw.id);
    if (error) return { ...dbErrorState(error, 'line'), values: raw };
  } else {
    const { count } = await supabase
      .from('sales_line')
      .select('id', { count: 'exact', head: true })
      .eq('document_id', documentId);
    const { error } = await supabase.from('sales_line').insert({
      ...parsed.data,
      tenant_id: session.tenantId,
      document_id: documentId,
      position: Math.min(count ?? 0, 999),
    });
    if (error) return { ...dbErrorState(error, 'line'), values: raw };
  }
  done(documentId);
}

/** Adds a prepaid credit pack line at the current credit price. */
export async function addCreditPack(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const documentId = raw.document_id;
  if (!isUuid(documentId)) return { error: 'That document no longer exists.' };
  const [settings, { credits: c }] = await Promise.all([loadBooksSetting(), loadFramework()]);
  const parsed = creditPackSchema.safeParse({
    credits: raw.credits,
    vat_code: settings.vat_registered ? raw.pack_vat_code : 'none',
  });
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { count } = await supabase
    .from('sales_line')
    .select('id', { count: 'exact', head: true })
    .eq('document_id', documentId);
  const { error } = await supabase.from('sales_line').insert({
    tenant_id: session.tenantId,
    document_id: documentId,
    position: Math.min(count ?? 0, 999),
    description: creditPackDescription(
      parsed.data.credits,
      Number(c.credits_per_hour),
      c.credit_expiry_months,
    ),
    quantity: parsed.data.credits,
    unit_price: Number(c.credit_value_gbp),
    vat_code: parsed.data.vat_code,
    is_credits: true,
  });
  if (error) return { ...dbErrorState(error, 'credit pack'), values: raw };
  done(documentId);
}

export async function deleteLine(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const documentId = formData.get('document_id');
  if (!isUuid(id) || !isUuid(documentId)) redirect('/books');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('sales_line').delete().eq('id', id);
  if (error) redirect(`/books/${documentId}?problem=locked`);
  done(documentId);
}

/** Status of a quote (sent, accepted, declined) or sales order (confirmed, completed, cancelled). */
export async function setDocumentStatus(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const kind = formData.get('kind');
  const status = String(formData.get('status'));
  if (!isUuid(id) || (kind !== 'quote' && kind !== 'order')) redirect('/books');
  if (!(DOC_STATUSES[kind] as readonly string[]).includes(status)) redirect(`/books/${id}`);
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('sales_document')
    .update({ status })
    .eq('id', id)
    .eq('kind', kind);
  if (error) redirect(`/books/${id}?problem=status`);
  done(id, status);
}

/**
 * A new draft sales order or invoice made from a quote or order: same client, engagement and
 * lines, linked back to where it came from.
 */
export async function makeFromDocument(formData: FormData) {
  const session = await requireWriter();
  const id = formData.get('id');
  const target = formData.get('target');
  if (!isUuid(id) || (target !== 'order' && target !== 'invoice')) redirect('/books');
  const supabase = await supabaseServer();
  const { data: source } = await supabase
    .from('sales_document')
    .select(
      'id, kind, ref, organisation_id, contact_id, engagement_id, title, customer_reference, notes',
    )
    .eq('id', id)
    .in('kind', target === 'order' ? ['quote'] : ['quote', 'order'])
    .maybeSingle();
  if (!source) redirect(`/books/${id}?problem=status`);
  const { data: lines } = await supabase
    .from('sales_line')
    .select('position, description, quantity, unit_price, vat_code, is_credits')
    .eq('document_id', id)
    .order('position');
  const { data: made, error } = await supabase
    .from('sales_document')
    .insert({
      tenant_id: session.tenantId,
      kind: target,
      source_id: source.id,
      organisation_id: source.organisation_id,
      contact_id: source.contact_id,
      engagement_id: source.engagement_id,
      title: source.title,
      customer_reference: source.customer_reference ?? source.ref,
      notes: source.notes,
    })
    .select('id')
    .single();
  if (error) redirect(`/books/${id}?problem=${target}`);
  if (lines && lines.length > 0) {
    const { error: lineError } = await supabase
      .from('sales_line')
      .insert(lines.map((l) => ({ ...l, tenant_id: session.tenantId, document_id: made.id })));
    if (lineError) redirect(`/books/${made.id}?problem=lines`);
  }
  done(made.id, `from-${source.kind}`);
}

async function setInvoice(
  id: string,
  values: {
    status: string;
    issue_date?: string;
    due_date?: string;
    paid_on?: string;
    void_reason?: string;
  },
  raw: Record<string, string>,
  flash: string,
): Promise<FormState> {
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('sales_document')
    .update(values)
    .eq('id', id)
    .eq('kind', 'invoice');
  if (error) {
    if (error.code === '23514' && error.message.includes('at least one line'))
      return { error: 'Add at least one line before issuing the invoice.', values: raw };
    return { ...dbErrorState(error, 'invoice'), values: raw };
  }
  done(id, flash);
}

export async function issueInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That invoice no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY };
  const parsed = issueInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const settings = await loadBooksSetting();
  const due = new Date(`${parsed.data.issue_date}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + settings.payment_terms_days);
  return setInvoice(
    raw.id,
    {
      status: 'issued',
      issue_date: parsed.data.issue_date,
      due_date: due.toISOString().slice(0, 10),
    },
    raw,
    'issued',
  );
}

export async function markInvoicePaid(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That invoice no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY };
  const parsed = paidInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const result = await setInvoice(
    raw.id,
    { status: 'paid', paid_on: parsed.data.paid_on },
    raw,
    'paid',
  );
  revalidatePath('/organisations', 'layout');
  return result;
}

export async function voidInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That invoice no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY };
  const parsed = voidInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  return setInvoice(raw.id, { status: 'void', void_reason: parsed.data.void_reason }, raw, 'void');
}
