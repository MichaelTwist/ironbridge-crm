'use server';

import { redirect } from 'next/navigation';
import type { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { asDocKind, DOC_KIND, DOC_STATUSES, isPurchase } from '@/lib/books';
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

const ADMIN_ONLY = {
  invoice: 'Only an admin can issue, pay or void an invoice.',
  bill: 'Only an admin can approve, pay or void a supplier bill.',
};

function done(id: string, flash?: string): never {
  revalidatePath('/books', 'layout');
  redirect(`/books/${id}${flash ? `?saved=${flash}` : ''}`);
}

type ParsedLine = { id: string | null; data: z.infer<typeof salesLineSchema> };

/**
 * The line editor's rows (a JSON "lines" field), each checked like a single line. Lines of a
 * purchase order or bill also carry their expense category.
 */
function parseLines(
  field: FormDataEntryValue | null,
  vatRegistered: boolean,
  withCategory = false,
):
  | { lines: ParsedLine[] }
  | { error: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } {
  let raw: unknown;
  try {
    raw = JSON.parse(String(field ?? '[]'));
  } catch {
    return { error: 'The lines could not be read. Reload the page and try again.' };
  }
  if (!Array.isArray(raw) || raw.length > 200) return { error: 'Too many lines (200 at most).' };
  const fieldErrors: Record<string, string> = {};
  const lines: ParsedLine[] = [];
  raw.forEach((r: Record<string, unknown>, i) => {
    const clean = (v: unknown) => String(v ?? '').replace(/[£,\s]/g, '');
    const parsed = salesLineSchema.safeParse({
      description: String(r?.description ?? ''),
      quantity: clean(r?.quantity),
      unit_price: clean(r?.unit_price),
      vat_code: vatRegistered ? r?.vat_code : 'none',
      category_id: withCategory ? String(r?.category_id ?? '') : '',
      service_item_id: withCategory ? '' : String(r?.service_item_id ?? ''),
    });
    if (!parsed.success) {
      fieldErrors[`line_${i}`] = parsed.error.issues.map((x) => x.message).join('. ');
      return;
    }
    lines.push({ id: isUuid(r?.id) ? (r.id as string) : null, data: parsed.data });
  });
  if (Object.keys(fieldErrors).length)
    return { error: 'Some lines need fixing (see below).', fieldErrors };
  return { lines };
}

/** Creates or updates a quote's or invoice's heading details. */
export async function saveDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = salesDocumentSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const { kind, ...values } = parsed.data;
  const supabase = await supabaseServer();
  // A new document can arrive with its lines, typed on the same form.
  const newLines = raw.id
    ? null
    : parseLines(
        formData.get('lines'),
        (await loadBooksSetting()).vat_registered,
        isPurchase(kind),
      );
  if (newLines && 'error' in newLines) return { ...newLines, values: raw };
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
  const lines = newLines?.lines ?? [];
  if (lines.length) {
    const { error: linesError } = await supabase.from('sales_line').insert(
      lines.map((l, position) => ({
        ...l.data,
        position,
        tenant_id: session.tenantId,
        document_id: data.id,
      })),
    );
    if (linesError) redirect(`/books/${data.id}?problem=new-lines`);
  }
  done(data.id);
}

export async function deleteDocument(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const listPath = DOC_KIND[asDocKind(formData.get('kind'))].path;
  if (!isUuid(id)) redirect('/books');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('sales_document').delete().eq('id', id);
  if (error) redirect(`/books/${id}?problem=delete`);
  revalidatePath('/books', 'layout');
  redirect(`${listPath}?saved=deleted`);
}

/**
 * Saves every ordinary line of a draft at once, from the in-place line editor: changes the lines
 * that are still there, adds the new ones and removes the rest, in the order shown. Credit-pack
 * lines are left alone. The database refuses changes to a document that is no longer a draft.
 */
export async function saveLines(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const documentId = formData.get('document_id');
  if (!isUuid(documentId)) return { error: 'That document no longer exists.' };
  const settings = await loadBooksSetting();
  const supabase = await supabaseServer();
  const { data: doc } = await supabase
    .from('sales_document')
    .select('kind')
    .eq('id', documentId)
    .maybeSingle();
  if (!doc) return { error: 'That document no longer exists.' };
  const parsedLines = parseLines(
    formData.get('lines'),
    settings.vat_registered,
    isPurchase(doc.kind),
  );
  if ('error' in parsedLines) return parsedLines;
  const lines = parsedLines.lines;
  const { data: existing, error: readError } = await supabase
    .from('sales_line')
    .select('id, is_credits')
    .eq('document_id', documentId);
  if (readError) return dbErrorState(readError, 'lines');
  const mine = new Set((existing ?? []).filter((l) => !l.is_credits).map((l) => l.id));
  const keep = new Set(lines.map((l) => l.id).filter((id): id is string => !!id && mine.has(id)));
  const gone = [...mine].filter((id) => !keep.has(id));
  if (gone.length) {
    const { error } = await supabase.from('sales_line').delete().in('id', gone);
    if (error) return dbErrorState(error, 'lines');
  }
  for (const [position, l] of lines.entries()) {
    const { error } =
      l.id && keep.has(l.id)
        ? await supabase
            .from('sales_line')
            .update({ ...l.data, position })
            .eq('id', l.id)
        : await supabase.from('sales_line').insert({
            ...l.data,
            position,
            tenant_id: session.tenantId,
            document_id: documentId,
          });
    if (error) return dbErrorState(error, 'lines');
  }
  done(documentId, 'lines-saved');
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

/**
 * Status of a quote (sent, accepted, declined), sales order (confirmed, completed, cancelled) or
 * purchase order (sent, received, cancelled).
 */
export async function setDocumentStatus(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const kind = formData.get('kind');
  const status = String(formData.get('status'));
  if (!isUuid(id) || (kind !== 'quote' && kind !== 'order' && kind !== 'purchase_order'))
    redirect('/books');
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

const MADE_FROM = { order: ['quote'], invoice: ['quote', 'order'], bill: ['purchase_order'] };

/**
 * A new draft sales order or invoice made from a quote or order, or a draft supplier bill made
 * from a purchase order: same company, engagement and lines, linked back to where it came from.
 */
export async function makeFromDocument(formData: FormData) {
  const session = await requireWriter();
  const id = formData.get('id');
  const target = formData.get('target');
  if (!isUuid(id) || (target !== 'order' && target !== 'invoice' && target !== 'bill'))
    redirect('/books');
  const supabase = await supabaseServer();
  const { data: source } = await supabase
    .from('sales_document')
    .select(
      'id, kind, ref, organisation_id, contact_id, engagement_id, title, customer_reference, notes',
    )
    .eq('id', id)
    .in('kind', MADE_FROM[target])
    .maybeSingle();
  if (!source) redirect(`/books/${id}?problem=status`);
  const { data: lines } = await supabase
    .from('sales_line')
    .select(
      'position, description, quantity, unit_price, vat_code, is_credits, category_id, service_item_id',
    )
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
      // A bill's reference is the supplier's own invoice number, typed in when it arrives.
      customer_reference: target === 'bill' ? null : (source.customer_reference ?? source.ref),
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

async function setPosted(
  kind: 'invoice' | 'bill',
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
    .eq('kind', kind);
  if (error) {
    if (error.code === '23514' && error.message.includes('at least one line'))
      return {
        error: `Add at least one line before ${kind === 'invoice' ? 'issuing the invoice' : 'approving the bill'}.`,
        values: raw,
      };
    if (error.code === '23514' && error.message.includes('needs a category'))
      return { error: 'Choose a category for every line, then approve the bill.', values: raw };
    return { ...dbErrorState(error, kind === 'invoice' ? 'invoice' : 'bill'), values: raw };
  }
  done(id, flash);
}

export async function issueInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That invoice no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY.invoice };
  const parsed = issueInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const settings = await loadBooksSetting();
  const due = new Date(`${parsed.data.issue_date}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + settings.payment_terms_days);
  return setPosted(
    'invoice',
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
  if (session.role !== 'admin') return { error: ADMIN_ONLY.invoice };
  const parsed = paidInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const result = await setPosted(
    'invoice',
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
  if (session.role !== 'admin') return { error: ADMIN_ONLY.invoice };
  const parsed = voidInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  return setPosted(
    'invoice',
    raw.id,
    { status: 'void', void_reason: parsed.data.void_reason },
    raw,
    'void',
  );
}

/** Approves a supplier bill: it is then locked, owed and goes to the accounts export. */
export async function approveBill(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That bill no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY.bill };
  return setPosted('bill', raw.id, { status: 'approved' }, raw, 'approved');
}

export async function markBillPaid(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That bill no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY.bill };
  const parsed = paidInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  return setPosted(
    'bill',
    raw.id,
    { status: 'paid', paid_on: parsed.data.paid_on },
    raw,
    'bill-paid',
  );
}

export async function voidBill(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (!isUuid(raw.id)) return { error: 'That bill no longer exists.' };
  if (session.role !== 'admin') return { error: ADMIN_ONLY.bill };
  const parsed = voidInvoiceSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  return setPosted(
    'bill',
    raw.id,
    { status: 'void', void_reason: parsed.data.void_reason },
    raw,
    'bill-void',
  );
}
