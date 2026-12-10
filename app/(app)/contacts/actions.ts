'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { contactSchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

export async function saveContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = contactSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That record no longer exists.' };
    const { error } = await supabase.from('contact').update(parsed.data).eq('id', id);
    if (error) return { ...dbErrorState(error, 'contact'), values: formObject(formData) };
  } else {
    const { data, error } = await supabase
      .from('contact')
      .insert({ ...parsed.data, tenant_id: session.tenantId })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'contact'), values: formObject(formData) };
    id = data.id;
  }
  revalidatePath('/contacts');
  redirect(`/contacts/${id}`);
}

export async function setContactArchived(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/contacts');
  const archive = formData.get('archive') === 'true';
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('contact')
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(`Could not update the contact (${error.code})`);
  revalidatePath('/contacts');
  redirect(`/contacts/${id}`);
}
