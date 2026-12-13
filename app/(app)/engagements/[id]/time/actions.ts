'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { parseDuration } from '@/lib/credits';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { fieldErrors, formObject, timeEntrySchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

/** Logs time on an engagement. */
export async function logTime(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const engagementId = raw.engagement_id;
  if (!isUuid(engagementId)) return { error: 'That engagement no longer exists.' };
  const parsed = timeEntrySchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const minutes = parseDuration(raw.duration ?? '');
  if (minutes === null)
    return {
      fieldErrors: { duration: 'Enter a time like 1.5, 1:30, 90m or 2h (up to 24 hours)' },
      values: raw,
    };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('time_entry').insert({
    ...parsed.data,
    minutes,
    tenant_id: session.tenantId,
    engagement_id: engagementId,
  });
  if (error) return { ...dbErrorState(error, 'time'), values: raw };
  revalidatePath(`/engagements/${engagementId}`, 'layout');
  redirect(`/engagements/${engagementId}/time?logged=1`);
}

export async function deleteTimeEntry(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const engagementId = formData.get('engagement_id');
  if (!isUuid(id) || !isUuid(engagementId)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('time_entry').delete().eq('id', id);
  if (error) throw new Error(`Could not remove the time (${error.code})`);
  revalidatePath(`/engagements/${engagementId}`, 'layout');
}
