'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import {
  campaignSchema,
  fieldErrors,
  formObject,
  mailingListSchema,
  type FormState,
} from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

export async function saveCampaign(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = campaignSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That campaign no longer exists.' };
    const { error } = await supabase.from('campaign').update(parsed.data).eq('id', id);
    if (error) {
      if (error.code === '42501')
        return {
          error: 'This campaign has been sent, so it can no longer be changed.',
          values: raw,
        };
      return { ...dbErrorState(error, 'campaign'), values: raw };
    }
  } else {
    const { data, error } = await supabase
      .from('campaign')
      .insert({ ...parsed.data, tenant_id: session.tenantId })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'campaign'), values: raw };
    id = data.id;
  }
  revalidatePath('/campaigns');
  redirect(`/campaigns/${id}`);
}

export async function deleteCampaign(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/campaigns');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('campaign').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the campaign (${error.code})`);
  revalidatePath('/campaigns');
  redirect('/campaigns');
}

const SEND_ERRORS: Record<string, string> = {
  '55000': 'Email sending is not set up yet, or this campaign has already been sent.',
  '22023': 'No one on this list can be emailed. Check the list and try again.',
  '42501': "Your role can't send campaigns.",
  P0002: 'That campaign no longer exists.',
};

/** Sends a draft: the database works out who may be emailed and queues them. */
export async function sendCampaign(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return { error: 'That campaign no longer exists.' };
  if (formData.get('confirm') !== 'on')
    return { fieldErrors: { confirm: 'Tick the box to confirm' } };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('queue_campaign', { p_campaign: id });
  if (error) {
    console.error(`[db] queue_campaign: ${error.code} ${error.message}`);
    return { error: SEND_ERRORS[error.code] ?? 'The campaign could not be sent. Try again.' };
  }
  revalidatePath('/campaigns');
  redirect(`/campaigns/${id}?queued=1`);
}

export async function stopCampaign(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/campaigns');
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('stop_campaign', { p_campaign: id });
  if (error && error.code !== '55000')
    throw new Error(`Could not stop the campaign (${error.code})`);
  revalidatePath(`/campaigns/${id}`);
  redirect(`/campaigns/${id}`);
}

export async function saveList(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = mailingListSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That list no longer exists.' };
    const { error } = await supabase.from('mailing_list').update(parsed.data).eq('id', id);
    if (error) return { ...dbErrorState(error, 'list'), values: raw };
  } else {
    const { data, error } = await supabase
      .from('mailing_list')
      .insert({ ...parsed.data, tenant_id: session.tenantId })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'list'), values: raw };
    id = data.id;
  }
  revalidatePath('/campaigns/lists');
  redirect(`/campaigns/lists/${id}`);
}

export async function setListArchived(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/campaigns/lists');
  const archive = formData.get('archive') === 'true';
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('mailing_list')
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(`Could not update the list (${error.code})`);
  revalidatePath('/campaigns/lists');
  redirect(archive ? '/campaigns/lists' : `/campaigns/lists/${id}`);
}

/** Adds the ticked contacts to a list. Anyone already on it is left as they are. */
export async function addListMembers(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const listId = formData.get('list_id');
  if (!isUuid(listId)) return { error: 'That list no longer exists.' };
  const ids = [...new Set(formData.getAll('contact_id').filter(isUuid))].slice(0, 1000);
  if (!ids.length) return { error: 'Tick at least one contact.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('mailing_list_member').upsert(
    ids.map((contact_id) => ({ tenant_id: session.tenantId, list_id: listId, contact_id })),
    { onConflict: 'tenant_id,list_id,contact_id', ignoreDuplicates: true },
  );
  if (error) return dbErrorState(error, 'list');
  revalidatePath(`/campaigns/lists/${listId}`);
  redirect(`/campaigns/lists/${listId}?added=${ids.length}`);
}

export async function removeListMember(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const listId = formData.get('list_id');
  if (!isUuid(id) || !isUuid(listId)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('mailing_list_member').delete().eq('id', id);
  if (error) throw new Error(`Could not remove the contact (${error.code})`);
  revalidatePath(`/campaigns/lists/${listId}`);
}
