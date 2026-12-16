'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { fieldErrors, formObject, serviceItemSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

/** Adds a service code to the price list, or saves one. Admins only (the database agrees). */
export async function saveServiceItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (session.role !== 'admin')
    return { error: 'Only an admin can change the service codes.', values: raw };
  const parsed = serviceItemSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = raw.id
    ? isUuid(raw.id)
      ? await supabase.from('service_item').update(parsed.data).eq('id', raw.id)
      : { error: null }
    : await supabase
        .from('service_item')
        .insert({ ...parsed.data, tenant_id: session.tenantId, sort_order: 1000 });
  if (error) {
    if (error.code === '23505')
      return { fieldErrors: { code: 'That code is already in use.' }, values: raw };
    return { ...dbErrorState(error, 'service code'), values: raw };
  }
  revalidatePath('/settings/services');
  revalidatePath('/books', 'layout');
  redirect('/settings/services?saved=1');
}
