'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid, must } from '@/lib/data/db';
import { DOCUMENT_BUCKET } from '@/lib/documents';
import { ProgrammeError, topoOrder } from '@/lib/programme';
import { fieldErrors, formObject, programmeTaskSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

/** Adds or updates a task and replaces the list of tasks it follows. */
export async function saveProgrammeTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const engagementId = raw.engagement_id;
  if (!isUuid(engagementId)) return { error: 'That engagement no longer exists.' };
  const parsed = programmeTaskSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const follows = formData.getAll('follows').filter(isUuid);
  const supabase = await supabaseServer();

  // Refuse a change that would make tasks depend on each other in a loop.
  const existing = must(
    await supabase
      .from('programme_link')
      .select('predecessor_id, successor_id')
      .eq('engagement_id', engagementId),
    'programme links',
  );
  const taskIds = must(
    await supabase.from('programme_task').select('id').eq('engagement_id', engagementId),
    'programme',
  ).map((t) => t.id);

  let id = raw.id;
  if (id && !isUuid(id)) return { error: 'That task no longer exists.' };
  const probeId = id || 'new-task';
  try {
    topoOrder(
      [...taskIds.filter((t) => t !== probeId), probeId],
      [
        ...existing
          .filter((l) => l.successor_id !== probeId)
          .map((l) => ({ pred: l.predecessor_id, succ: l.successor_id })),
        ...follows.map((f) => ({ pred: f, succ: probeId })),
      ],
    );
  } catch (e) {
    if (e instanceof ProgrammeError)
      return {
        fieldErrors: { follows: 'That would make tasks depend on each other in a loop' },
        values: raw,
      };
    throw e;
  }

  if (id) {
    const { error } = await supabase.from('programme_task').update(parsed.data).eq('id', id);
    if (error) return { ...dbErrorState(error, 'task'), values: raw };
  } else {
    const nextOrder = taskIds.length + 1;
    const { data, error } = await supabase
      .from('programme_task')
      .insert({
        ...parsed.data,
        tenant_id: session.tenantId,
        engagement_id: engagementId,
        sort_order: nextOrder,
      })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'task'), values: raw };
    id = data.id;
  }

  const { error: delError } = await supabase.from('programme_link').delete().eq('successor_id', id);
  if (delError) return { ...dbErrorState(delError, 'task links'), values: raw };
  if (follows.length) {
    const { error } = await supabase.from('programme_link').insert(
      follows.map((f) => ({
        tenant_id: session.tenantId,
        engagement_id: engagementId,
        predecessor_id: f,
        successor_id: id,
      })),
    );
    if (error) return { ...dbErrorState(error, 'task links'), values: raw };
  }
  revalidatePath(`/engagements/${engagementId}`, 'layout');
  redirect(`/engagements/${engagementId}/programme`);
}

export async function deleteProgrammeTask(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const engagementId = formData.get('engagement_id');
  if (!isUuid(id) || !isUuid(engagementId)) redirect('/engagements');
  const supabase = await supabaseServer();
  // Remove the item's files from storage first; the database then removes their records with it.
  const docs = must(
    await supabase.from('plan_document').select('storage_path').eq('programme_task_id', id),
    'plan item documents',
  );
  if (docs.length) {
    const { error: fileError } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .remove(docs.map((d) => d.storage_path));
    if (fileError) throw new Error("Could not remove the task's documents. Please try again.");
  }
  const { error } = await supabase.from('programme_task').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the task (${error.code})`);
  revalidatePath(`/engagements/${engagementId}`, 'layout');
  redirect(`/engagements/${engagementId}/programme`);
}

/** Quick progress update from the programme table. */
export async function setTaskProgress(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const engagementId = formData.get('engagement_id');
  const pct = Number(formData.get('percent_complete'));
  if (!isUuid(id) || !isUuid(engagementId) || !Number.isInteger(pct) || pct < 0 || pct > 100)
    return;
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('programme_task')
    .update({ percent_complete: pct })
    .eq('id', id);
  if (error) throw new Error(`Could not update the task (${error.code})`);
  revalidatePath(`/engagements/${engagementId}`, 'layout');
}

const dragSchema = z.union([
  z.object({
    engagementId: z.uuid(),
    taskId: z.uuid(),
    start_no_earlier_than: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  z.object({
    engagementId: z.uuid(),
    taskId: z.uuid(),
    duration_days: z.number().int().min(1).max(1000),
  }),
]);

/** A bar dragged on the Gantt chart: a new earliest start, or a new length in working days. */
export async function dragProgrammeTask(input: unknown): Promise<{ error?: string }> {
  await requireWriter();
  const parsed = dragSchema.safeParse(input);
  if (!parsed.success) return { error: 'That change could not be read. Try again.' };
  const { engagementId, taskId, ...change } = parsed.data;
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('programme_task')
    .update(change)
    .eq('id', taskId)
    .eq('engagement_id', engagementId)
    .select('id');
  if (error) return { error: `Could not save the change (${error.code}).` };
  if (!data?.length) return { error: 'You cannot change this programme.' };
  revalidatePath(`/engagements/${engagementId}`, 'layout');
  return {};
}
