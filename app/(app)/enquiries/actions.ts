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

/** Turns an enquiry into a contact (and an organisation, if a company was given). */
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
  if (enq.contact_id) redirect(`/contacts/${enq.contact_id}`);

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
  redirect(`/contacts/${contact.id}`);
}
