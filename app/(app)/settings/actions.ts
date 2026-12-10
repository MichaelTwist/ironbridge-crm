'use server';

import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { dbErrorState } from '@/lib/data/db';
import { alertSettingSchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

/** Saves where new-enquiry alerts go. Admins only (the database refuses anyone else). */
export async function saveAlertSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings');
  if (session.role !== 'admin') return { error: 'Only an admin can change alert settings.' };
  const parsed = alertSettingSchema.safeParse(formObject(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('alert_setting')
    .upsert({ ...parsed.data, tenant_id: session.tenantId }, { onConflict: 'tenant_id' });
  if (error) return { ...dbErrorState(error, 'alert settings'), values: formObject(formData) };
  redirect('/settings?saved=1');
}
