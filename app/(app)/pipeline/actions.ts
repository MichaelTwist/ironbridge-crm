'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { isOpen } from '@/lib/pipeline';
import { dealSchema, fieldErrors, formObject, lostDealSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate } from '@/lib/time';

/** Adds or updates a deal. */
export async function saveDeal(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = dealSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const values = { ...parsed.data, value_gbp: Number(parsed.data.value_gbp) };
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That deal no longer exists.' };
    const { error } = await supabase.from('deal').update(values).eq('id', id);
    if (error) return { ...dbErrorState(error, 'deal'), values: raw };
  } else {
    const enquiryId = isUuid(raw.enquiry_id) ? raw.enquiry_id : null;
    const { data, error } = await supabase
      .from('deal')
      .insert({
        ...values,
        owner_id: values.owner_id ?? session.userId,
        enquiry_id: enquiryId,
        tenant_id: session.tenantId,
      })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'deal'), values: raw };
    id = data.id;
  }
  revalidatePath('/pipeline', 'layout');
  redirect(`/pipeline/${id}?saved=1`);
}

/** Moves an open deal to another open stage (the arrows on the board). */
export async function moveDeal(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const stage = formData.get('stage');
  if (!isUuid(id) || typeof stage !== 'string' || !isOpen(stage)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('deal').update({ stage }).eq('id', id);
  if (error) throw new Error(`Could not move the deal (${error.code})`);
  revalidatePath('/pipeline', 'layout');
}

/**
 * Marks a deal won and starts its engagement (numbered ENG-YYYY-NNN by the database), then opens
 * the engagement's stages so FORGE can be applied.
 */
export async function winDeal(formData: FormData) {
  const session = await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return;
  const supabase = await supabaseServer();
  const { data: deal, error } = await supabase
    .from('deal')
    .select('id, title, organisation_id, contact_id, value_gbp, engagement_id, stage')
    .eq('id', id)
    .maybeSingle();
  if (error || !deal) throw new Error('Could not load the deal');
  let engagementId = deal.engagement_id;
  if (!engagementId) {
    const { data: eng, error: engError } = await supabase
      .from('engagement')
      .insert({
        tenant_id: session.tenantId,
        // The database numbers it ENG-YYYY-NNN (the ref column is filled by a trigger).
        ref: null as unknown as string,
        title: deal.title,
        organisation_id: deal.organisation_id,
        lead_contact_id: deal.contact_id,
        status: 'active',
        value_gbp: deal.value_gbp,
        start_date: londonDate(new Date().toISOString()),
      })
      .select('id')
      .single();
    if (engError) redirect(`/pipeline/${id}?problem=engagement`);
    engagementId = eng.id;
  }
  const { error: winError } = await supabase
    .from('deal')
    .update({
      stage: 'won',
      closed_on: londonDate(new Date().toISOString()),
      engagement_id: engagementId,
      lost_reason: null,
    })
    .eq('id', id);
  if (winError) redirect(`/pipeline/${id}?problem=won`);
  // A won client is a client, not a prospect.
  await supabase
    .from('organisation')
    .update({ kind: 'client' })
    .eq('id', deal.organisation_id)
    .eq('kind', 'prospect');
  revalidatePath('/', 'layout');
  redirect(`/engagements/${engagementId}/framework?from=deal`);
}

export async function loseDeal(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const raw = formObject(formData);
  const id = raw.id;
  if (!isUuid(id)) return { error: 'That deal no longer exists.' };
  const parsed = lostDealSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('deal')
    .update({
      stage: 'lost',
      lost_reason: parsed.data.lost_reason,
      closed_on: londonDate(new Date().toISOString()),
    })
    .eq('id', id);
  if (error) return { ...dbErrorState(error, 'deal'), values: raw };
  revalidatePath('/pipeline', 'layout');
  redirect(`/pipeline/${id}`);
}

/** Puts a won or lost deal back on the board, at negotiation. */
export async function reopenDeal(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('deal')
    .update({ stage: 'negotiation', closed_on: null, lost_reason: null })
    .eq('id', id);
  if (error) throw new Error(`Could not reopen the deal (${error.code})`);
  revalidatePath('/pipeline', 'layout');
  redirect(`/pipeline/${id}`);
}
