'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { diarySchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate, weekStart } from '@/lib/time';

export async function saveDiaryEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = diarySchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const supabase = await supabaseServer();
  if (raw.id) {
    if (!isUuid(raw.id)) return { error: 'That entry no longer exists.' };
    const { error } = await supabase.from('diary_entry').update(parsed.data).eq('id', raw.id);
    if (error) return { ...dbErrorState(error, 'diary entry'), values: formObject(formData) };
  } else {
    const { error } = await supabase
      .from('diary_entry')
      .insert({ ...parsed.data, tenant_id: session.tenantId });
    if (error) return { ...dbErrorState(error, 'diary entry'), values: formObject(formData) };
  }
  revalidatePath('/diary');
  redirect(`/diary?week=${weekStart(londonDate(parsed.data.starts_at))}`);
}

export async function setDiaryDone(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return;
  const done = formData.get('done') === 'true';
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('diary_entry')
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(`Could not update the entry (${error.code})`);
  revalidatePath('/diary');
  revalidatePath('/home');
}

export async function deleteDiaryEntry(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/diary');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('diary_entry').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the entry (${error.code})`);
  revalidatePath('/diary');
  redirect('/diary');
}
