'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { engagementSchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

export async function saveEngagement(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = engagementSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const values = {
    ...parsed.data,
    value_gbp: parsed.data.value_gbp === null ? null : Number(parsed.data.value_gbp),
  };
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That record no longer exists.' };
    const { error } = await supabase.from('engagement').update(values).eq('id', id);
    if (error) return { ...dbErrorState(error, 'engagement'), values: formObject(formData) };
  } else {
    // The database numbers it ENG-YYYY-NNN (the ref column is filled by a trigger).
    const { data, error } = await supabase
      .from('engagement')
      .insert({ ...values, tenant_id: session.tenantId, ref: null as unknown as string })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'engagement'), values: formObject(formData) };
    id = data.id;
    if (values.lead_contact_id) {
      await supabase.from('engagement_contact').insert({
        tenant_id: session.tenantId,
        engagement_id: id,
        contact_id: values.lead_contact_id,
        role: 'Lead contact',
      });
    }
  }
  revalidatePath('/engagements');
  redirect(`/engagements/${id}`);
}

export async function setEngagementArchived(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/engagements');
  const archive = formData.get('archive') === 'true';
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('engagement')
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(`Could not update the engagement (${error.code})`);
  revalidatePath('/engagements');
  redirect(`/engagements/${id}`);
}

const linkSchema = z.object({
  engagement_id: z.uuid(),
  contact_id: z.uuid('Choose a person'),
  role: z.string().trim().max(100).optional(),
});

export async function addEngagementContact(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireWriter();
  const parsed = linkSchema.safeParse(formObject(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const supabase = await supabaseServer();
  const { error } = await supabase.from('engagement_contact').insert({
    tenant_id: session.tenantId,
    engagement_id: parsed.data.engagement_id,
    contact_id: parsed.data.contact_id,
    role: parsed.data.role || null,
  });
  if (error) return { ...dbErrorState(error, 'link'), values: formObject(formData) };
  revalidatePath(`/engagements/${parsed.data.engagement_id}`);
  return null;
}

export async function removeEngagementContact(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const engagementId = formData.get('engagement_id');
  if (!isUuid(id) || !isUuid(engagementId)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('engagement_contact').delete().eq('id', id);
  if (error) throw new Error(`Could not remove the person (${error.code})`);
  revalidatePath(`/engagements/${engagementId}`);
}
