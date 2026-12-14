'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { splitName } from '@/lib/names';
import { ENQUIRY_STATUSES } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';

export async function setEnquiryStatus(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const status = formData.get('status');
  if (
    !isUuid(id) ||
    typeof status !== 'string' ||
    !(ENQUIRY_STATUSES as readonly string[]).includes(status)
  )
    return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('enquiry').update({ status }).eq('id', id);
  if (error) throw new Error(`Could not update the enquiry (${error.code})`);
  revalidatePath('/enquiries', 'layout');
}

/**
 * Turns an enquiry into a contact (and a company, if one was given). With "then=deal" it goes on
 * to a new deal for them, so an enquiry becomes company, contact and deal in one go.
 */
function nextStep(
  then: FormDataEntryValue | null,
  enquiryId: string,
  contactId: string,
  organisationId: string | null,
  title: string,
): never {
  if (then !== 'deal') redirect(`/contacts/${contactId}`);
  const q = new URLSearchParams({ enquiry_id: enquiryId, contact_id: contactId, title });
  if (organisationId) q.set('organisation_id', organisationId);
  redirect(`/pipeline/new?${q}`);
}

export async function convertEnquiry(formData: FormData) {
  const session = await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return;
  const supabase = await supabaseServer();
  const { data: enq, error } = await supabase
    .from('enquiry')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error || !enq) throw new Error('Could not load the enquiry');
  const then = formData.get('then');
  const title = enq.company
    ? `Enquiry from ${enq.company}`.slice(0, 120)
    : `Enquiry from ${enq.name}`.slice(0, 120);
  if (enq.contact_id) {
    const { data: known } = await supabase
      .from('contact')
      .select('organisation_id')
      .eq('id', enq.contact_id)
      .maybeSingle();
    nextStep(then, id, enq.contact_id, known?.organisation_id ?? null, title);
  }

  let organisationId: string | null = null;
  if (enq.company) {
    const { data: existing } = await supabase
      .from('organisation')
      .select('id')
      .ilike(
        'name',
        enq.company.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .limit(1)
      .maybeSingle();
    if (existing) organisationId = existing.id;
    else {
      const { data: org, error: orgError } = await supabase
        .from('organisation')
        .insert({ tenant_id: session.tenantId, name: enq.company.slice(0, 200), kind: 'prospect' })
        .select('id')
        .single();
      if (orgError) throw new Error(`Could not create the organisation (${orgError.code})`);
      organisationId = org.id;
    }
  }
  const { data: contact, error: contactError } = await supabase
    .from('contact')
    .insert({
      tenant_id: session.tenantId,
      ...splitName(enq.name),
      email: enq.email,
      organisation_id: organisationId,
      source: 'Website enquiry',
      lawful_basis: 'legitimate_interests',
      consent_note: `Enquired through the website on ${formatPlainDate(londonDate(enq.received_at))}`,
    })
    .select('id')
    .single();
  if (contactError) throw new Error(`Could not create the contact (${contactError.code})`);
  await supabase.from('note').insert({
    tenant_id: session.tenantId,
    contact_id: contact.id,
    body: `Website enquiry:\n\n${enq.message}`,
  });
  await supabase
    .from('enquiry')
    .update({ status: 'converted', contact_id: contact.id })
    .eq('id', id);
  revalidatePath('/enquiries', 'layout');
  nextStep(then, id, contact.id, organisationId, title);
}
