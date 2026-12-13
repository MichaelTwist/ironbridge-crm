'use server';

import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import {
  alertSettingSchema,
  emailSettingSchema,
  fieldErrors,
  formObject,
  type FormState,
} from '@/lib/schemas';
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

const dayFields = (formData: FormData) => ({
  day: String(formData.get('day') ?? ''),
  name: String(formData.get('name') ?? '').trim(),
});

/** Adds a bank holiday or closure day. Admins only (the database refuses anyone else). */
export async function addNonWorkingDay(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings');
  if (session.role !== 'admin') return { error: 'Only an admin can change working days.' };
  const { day, name } = dayFields(formData);
  const errors: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) errors.day = 'Choose a date';
  if (name.length < 1 || name.length > 100) errors.name = 'Give it a name (up to 100 characters)';
  if (Object.keys(errors).length) return { fieldErrors: errors, values: { day, name } };
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('non_working_day')
    .insert({ tenant_id: session.tenantId, day, name });
  if (error) return { ...dbErrorState(error, 'day'), values: { day, name } };
  redirect('/settings?saved=1#working-days');
}

export async function deleteNonWorkingDay(formData: FormData) {
  const session = await requireSession('/settings');
  const id = formData.get('id');
  if (session.role !== 'admin' || !isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('non_working_day').delete().eq('id', id);
  if (error) throw new Error(`Could not remove the day (${error.code})`);
  redirect('/settings#working-days');
}

/** Saves who campaign email comes from and where replies go. Admins only (the database refuses anyone else). */
export async function saveEmailSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings');
  if (session.role !== 'admin') return { error: 'Only an admin can change email settings.' };
  const raw = formObject(formData);
  const parsed = emailSettingSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('email_setting')
    .upsert({ ...parsed.data, tenant_id: session.tenantId }, { onConflict: 'tenant_id' });
  if (error) return { ...dbErrorState(error, 'email settings'), values: raw };
  redirect('/settings?saved=1#campaign-email');
}
