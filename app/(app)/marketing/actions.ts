'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { ITEM_STATUSES, matchOwner, parsePlanCsv } from '@/lib/marketing-plan';
import {
  fieldErrors,
  formObject,
  marketingItemSchema,
  marketingPlanSchema,
  type FormState,
} from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

export async function savePlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const parsed = marketingPlanSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That plan no longer exists.' };
    const { error } = await supabase.from('marketing_plan').update(parsed.data).eq('id', id);
    if (error) return { ...dbErrorState(error, 'plan'), values: raw };
  } else {
    const { data, error } = await supabase
      .from('marketing_plan')
      .insert({ ...parsed.data, tenant_id: session.tenantId })
      .select('id')
      .single();
    if (error) return { ...dbErrorState(error, 'plan'), values: raw };
    id = data.id;
  }
  revalidatePath('/marketing');
  redirect(`/marketing/plans/${id}`);
}

export async function setPlanArchived(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/marketing');
  const archive = formData.get('archive') === 'true';
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('marketing_plan')
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(`Could not update the plan (${error.code})`);
  revalidatePath('/marketing');
  redirect(archive ? '/marketing' : `/marketing/plans/${id}`);
}

export async function saveItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const planId = raw.plan_id;
  if (!isUuid(planId)) return { error: 'That plan no longer exists.' };
  const parsed = marketingItemSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  let id = raw.id;
  if (id) {
    if (!isUuid(id)) return { error: 'That activity no longer exists.' };
    const { error } = await supabase.from('marketing_item').update(parsed.data).eq('id', id);
    if (error) return { ...dbErrorState(error, 'activity'), values: raw };
  } else {
    const { data, error } = await supabase
      .from('marketing_item')
      .insert({ ...parsed.data, plan_id: planId, tenant_id: session.tenantId })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23505')
        return { fieldErrors: { ref: 'Another activity in this plan has that ref' }, values: raw };
      return { ...dbErrorState(error, 'activity'), values: raw };
    }
    id = data.id;
  }
  revalidatePath(`/marketing/plans/${planId}`);
  redirect(`/marketing/plans/${planId}#item-${id}`);
}

export async function deleteItem(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const planId = formData.get('plan_id');
  if (!isUuid(id) || !isUuid(planId)) redirect('/marketing');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('marketing_item').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the activity (${error.code})`);
  revalidatePath(`/marketing/plans/${planId}`);
  redirect(`/marketing/plans/${planId}`);
}

/** The quick status change on a plan's list. */
export async function setItemStatus(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  const status = formData.get('status');
  const back = formData.get('back');
  if (!isUuid(id) || !(ITEM_STATUSES as readonly unknown[]).includes(status)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('marketing_item')
    .update({ status: status as (typeof ITEM_STATUSES)[number] })
    .eq('id', id);
  if (error) throw new Error(`Could not update the activity (${error.code})`);
  if (typeof back === 'string' && /^\/(marketing|home)(\/[0-9a-z/-]*)?$/.test(back))
    revalidatePath(back);
}

const MAX_FILE = 1_000_000;

/**
 * Loads a plan from CSV (pasted or a file). All or nothing: if any row has a problem, nothing is
 * loaded and every problem is listed. Rows with a ref already in the plan are updated; rows not in
 * the file are left alone.
 */
export async function importPlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const planId = formData.get('plan_id');
  if (!isUuid(planId)) return { error: 'That plan no longer exists.' };
  let text = String(formData.get('csv') ?? '');
  const file = formData.get('file');
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE) return { error: 'That file is over 1 MB.' };
    text = await file.text();
  }
  if (!text.trim()) return { error: 'Choose a CSV file or paste the plan.' };
  const { rows, errors } = parsePlanCsv(text);
  if (errors.length)
    return {
      error: `Nothing was loaded. Fix ${errors.length === 1 ? 'this' : 'these'} and try again:\n${errors.slice(0, 30).join('\n')}${errors.length > 30 ? `\n…and ${errors.length - 30} more.` : ''}`,
    };

  const supabase = await supabaseServer();
  const [{ data: users }, { data: existing }] = await Promise.all([
    supabase.from('app_user').select('id, display_name'),
    supabase.from('marketing_item').select('ref').eq('plan_id', planId),
  ]);
  const had = new Set((existing ?? []).map((e) => e.ref.toLowerCase()));
  // Match an existing row's ref whatever its case, so a re-import updates rather than duplicates.
  const caseOf = new Map((existing ?? []).map((e) => [e.ref.toLowerCase(), e.ref]));
  const records = rows.map(({ owner, statusGiven, ...r }) => {
    const ownerId = matchOwner(owner, users ?? []);
    return {
      statusGiven,
      ...r,
      ref: caseOf.get(r.ref.toLowerCase()) ?? r.ref,
      tenant_id: session.tenantId,
      plan_id: planId,
      owner_id: ownerId,
      owner_name: ownerId ? null : owner,
    };
  });
  // A blank status in the file keeps the status already set in the CRM (progress isn't lost on a
  // re-import); new rows start as planned.
  const keepStatus = records
    .filter((r) => !r.statusGiven && had.has(r.ref.toLowerCase()))
    .map((r) => {
      const { statusGiven, status, ...rest } = r;
      void statusGiven;
      void status;
      return rest;
    });
  const withStatus = records
    .filter((r) => r.statusGiven || !had.has(r.ref.toLowerCase()))
    .map((r) => {
      const { statusGiven, ...rest } = r;
      void statusGiven;
      return rest;
    });
  for (const batch of [withStatus, keepStatus]) {
    if (!batch.length) continue;
    const { error } = await supabase
      .from('marketing_item')
      .upsert(batch, { onConflict: 'tenant_id,plan_id,ref' });
    if (error) return dbErrorState(error, 'plan');
  }
  const updated = records.filter((r) => had.has(r.ref.toLowerCase())).length;
  revalidatePath(`/marketing/plans/${planId}`);
  redirect(`/marketing/plans/${planId}?loaded=${records.length - updated}-${updated}`);
}
