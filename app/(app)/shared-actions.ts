'use server';

import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { fieldErrors, formObject, noteSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const TARGETS = {
  organisation: ['organisation_id', '/organisations'],
  contact: ['contact_id', '/contacts'],
  engagement: ['engagement_id', '/engagements'],
  programme_task: ['programme_task_id', ''],
  diary_entry: ['diary_entry_id', '/diary'],
} as const;
// A plan item's page lives under its engagement: /engagements/<id>/programme/<task id>.
const PLAN_ITEM_PAGE = /^\/engagements\/[0-9a-f-]{36}\/programme\/[0-9a-f-]{36}$/;
type Target = keyof typeof TARGETS;
const isTarget = (v: unknown): v is Target => typeof v === 'string' && Object.hasOwn(TARGETS, v);

export async function addNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const target = formData.get('target');
  const recordId = formData.get('record_id');
  if (!isTarget(target) || !isUuid(recordId)) return { error: 'That record no longer exists.' };
  const parsed = noteSchema.safeParse({ body: formData.get('body') });
  if (!parsed.success) return fieldErrors(parsed.error, formObject(formData));
  const [column, base] = TARGETS[target];
  const supabase = await supabaseServer();
  const { error } = await supabase.from('note').insert({
    tenant_id: session.tenantId,
    body: parsed.data.body,
    organisation_id: column === 'organisation_id' ? recordId : null,
    contact_id: column === 'contact_id' ? recordId : null,
    engagement_id: column === 'engagement_id' ? recordId : null,
    programme_task_id: column === 'programme_task_id' ? recordId : null,
    diary_entry_id: column === 'diary_entry_id' ? recordId : null,
  });
  if (error) return { ...dbErrorState(error, 'note'), values: formObject(formData) };
  const back = formData.get('back');
  if (typeof back === 'string' && PLAN_ITEM_PAGE.test(back)) {
    revalidatePath(back);
    revalidatePath(back.replace(/\/[0-9a-f-]{36}$/, ''));
  } else if (base) revalidatePath(`${base}/${recordId}`);
  return null;
}

export async function deleteNote(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const back = formData.get('back');
  if (!isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('note').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the note (${error.code})`);
  if (
    typeof back === 'string' &&
    (/^\/(contacts|organisations|engagements|diary)\/[0-9a-f-]{36}$/.test(back) ||
      PLAN_ITEM_PAGE.test(back))
  )
    revalidatePath(back);
}
