'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { fieldErrors, formObject, organisationSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

export async function saveOrganisation(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = organisationSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That record no longer exists.' };
    const { error } = await supabase.from('organisation').update(parsed.data).eq('id', id);
    if (error) return { ...dbErrorState(error, 'organisation'), values: formObject(formData) };
  } else {
    const { data, error } = await supabase
      .from('organisation')
      .insert({ ...parsed.data, tenant_id: session.tenantId })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'organisation'), values: formObject(formData) };
    id = data.id;
  }
  revalidatePath('/organisations');
  redirect(`/organisations/${id}`);
}

export async function setOrganisationArchived(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/organisations');
  const archive = formData.get('archive') === 'true';
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('organisation')
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(`Could not update the organisation (${error.code})`);
  revalidatePath('/organisations');
  redirect(`/organisations/${id}`);
}
