'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid, must } from '@/lib/data/db';
import { discoverySessionSchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

/** Starts a discovery session, with every active question from the bank ready to score. */
export async function startDiscovery(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const organisationId = raw.organisation_id;
  if (!isUuid(organisationId)) return { error: 'That organisation no longer exists.' };
  const parsed = discoverySessionSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('discovery_session')
    .insert({ ...parsed.data, tenant_id: session.tenantId, organisation_id: organisationId })
    .select('id')
    .single();
  if (error) return { ...dbErrorState(error, 'discovery session'), values: raw };
  const questions = must(
    await supabase
      .from('discovery_question')
      .select('id, category, body')
      .eq('active', true)
      .order('category')
      .order('sort_order'),
    'questions',
  );
  if (questions.length) {
    const { error: qError } = await supabase.from('discovery_answer').insert(
      questions.map((q) => ({
        tenant_id: session.tenantId,
        session_id: data.id,
        question_id: q.id,
        category: q.category,
        body: q.body,
      })),
    );
    if (qError) return { ...dbErrorState(qError, 'questions'), values: raw };
  }
  revalidatePath(`/organisations/${organisationId}`, 'layout');
  redirect(`/organisations/${organisationId}/discovery/${data.id}`);
}

/** Saves the scores and notes for every question in a session. */
export async function saveDiscoveryAnswers(formData: FormData) {
  await requireWriter();
  const organisationId = formData.get('organisation_id');
  const sessionId = formData.get('session_id');
  if (!isUuid(organisationId) || !isUuid(sessionId)) return;
  const supabase = await supabaseServer();
  const ids = formData.getAll('answer_id').filter(isUuid);
  for (const id of ids) {
    const raw = formData.get(`score_${id}`);
    const score = raw === null || raw === '' ? null : Number(raw);
    const note = (formData.get(`note_${id}`)?.toString() ?? '').trim().slice(0, 1000) || null;
    if (score !== null && !(Number.isInteger(score) && score >= 0 && score <= 4)) continue;
    const { error } = await supabase
      .from('discovery_answer')
      .update({ score, note })
      .eq('id', id)
      .eq('session_id', sessionId);
    if (error) throw new Error(`Could not save the answers (${error.code})`);
  }
  const notes = (formData.get('notes')?.toString() ?? '').trim().slice(0, 5000) || null;
  const { error } = await supabase.from('discovery_session').update({ notes }).eq('id', sessionId);
  if (error) throw new Error(`Could not save the notes (${error.code})`);
  revalidatePath(`/organisations/${organisationId}`, 'layout');
  redirect(`/organisations/${organisationId}/discovery/${sessionId}?saved=1`);
}

export async function deleteDiscovery(formData: FormData) {
  await requireWriter();
  const organisationId = formData.get('organisation_id');
  const sessionId = formData.get('session_id');
  if (!isUuid(organisationId) || !isUuid(sessionId)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('discovery_session').delete().eq('id', sessionId);
  if (error) throw new Error(`Could not remove the session (${error.code})`);
  revalidatePath(`/organisations/${organisationId}`, 'layout');
  redirect(`/organisations/${organisationId}/discovery`);
}
