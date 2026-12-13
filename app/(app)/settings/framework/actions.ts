'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/auth/session';
import { dbErrorState, isUuid, must } from '@/lib/data/db';
import { parseTemplateLines } from '@/lib/framework';
import {
  creditSettingsSchema,
  fieldErrors,
  formObject,
  frameworkNameSchema,
  frameworkStageSchema,
  type FormState,
} from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const ADMIN_ONLY = { error: 'Only an admin can change the framework.' };
const done = (anchor = ''): never => {
  revalidatePath('/', 'layout');
  redirect(`/settings/framework?saved=1${anchor}`);
};

/** Renames the framework. */
export async function saveFrameworkName(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings/framework');
  if (session.role !== 'admin') return ADMIN_ONLY;
  const raw = formObject(formData);
  const parsed = frameworkNameSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('framework_setting')
    .upsert(
      { tenant_id: session.tenantId, name: parsed.data.framework_name },
      { onConflict: 'tenant_id' },
    );
  if (error) return { ...dbErrorState(error, 'framework name'), values: raw };
  return done();
}

/** Saves the credit settings: the name, value, hourly rate, expiry and low-balance warning. */
export async function saveCreditSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings/framework');
  if (session.role !== 'admin') return ADMIN_ONLY;
  const raw = formObject(formData);
  const parsed = creditSettingsSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('framework_setting')
    .upsert({ tenant_id: session.tenantId, ...parsed.data }, { onConflict: 'tenant_id' });
  if (error) return { ...dbErrorState(error, 'credit settings'), values: raw };
  return done('#credits');
}

/**
 * Saves a stage: its name, summary, whether it runs alongside the stage before, its gate
 * checklist and its standard tasks. Checklist items whose wording is unchanged keep their identity,
 * so ticks already made on engagements still count.
 */
export async function saveFrameworkStage(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings/framework');
  if (session.role !== 'admin') return ADMIN_ONLY;
  const raw = formObject(formData);
  const id = raw.id;
  if (!isUuid(id)) return { error: 'That stage no longer exists.' };
  const parsed = frameworkStageSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const gates = parseTemplateLines(raw.gates ?? '', 'item', { days: 0, credits: 0.5 });
  if (!gates.ok) return { fieldErrors: { gates: gates.error }, values: raw };
  const tasks = parseTemplateLines(raw.tasks ?? '', 'task', { days: 1, credits: 1 });
  if (!tasks.ok) return { fieldErrors: { tasks: tasks.error }, values: raw };

  const supabase = await supabaseServer();
  const { error } = await supabase.from('framework_stage').update(parsed.data).eq('id', id);
  if (error) return { ...dbErrorState(error, 'stage'), values: raw };

  // Gate items: keep matching wording, remove the rest, add the new, and set the order.
  const existing = must(
    await supabase.from('framework_gate_item').select('id, body').eq('stage_id', id),
    'gate checklist',
  );
  const keep = new Map<string, string>();
  for (const g of existing) if (!keep.has(g.body)) keep.set(g.body, g.id);
  const wanted = new Set(gates.lines.map((g) => g.name));
  const remove = existing.filter((g) => !wanted.has(g.body) || keep.get(g.body) !== g.id);
  if (remove.length) {
    const { error: e } = await supabase
      .from('framework_gate_item')
      .delete()
      .in(
        'id',
        remove.map((g) => g.id),
      );
    if (e) return { ...dbErrorState(e, 'gate checklist'), values: raw };
  }
  for (const [i, g] of gates.lines.entries()) {
    const body = g.name;
    const known = keep.get(body);
    const fields = { sort_order: i + 1, duration_days: g.duration_days, credits: g.credits };
    const { error: e } = known
      ? await supabase.from('framework_gate_item').update(fields).eq('id', known)
      : await supabase
          .from('framework_gate_item')
          .insert({ ...fields, tenant_id: session.tenantId, stage_id: id, body });
    if (e) return { ...dbErrorState(e, 'gate checklist'), values: raw };
    keep.delete(body);
  }

  // Standard tasks are only a template, so they are simply replaced.
  const { error: delError } = await supabase
    .from('framework_task_template')
    .delete()
    .eq('stage_id', id);
  if (delError) return { ...dbErrorState(delError, 'standard tasks'), values: raw };
  if (tasks.lines.length) {
    const { error: e } = await supabase.from('framework_task_template').insert(
      tasks.lines.map((t, i) => ({
        ...t,
        tenant_id: session.tenantId,
        stage_id: id,
        sort_order: i + 1,
      })),
    );
    if (e) return { ...dbErrorState(e, 'standard tasks'), values: raw };
  }
  return done(`#stage-${id}`);
}

/** Adds a new stage at the end. */
export async function addFrameworkStage(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/settings/framework');
  if (session.role !== 'admin') return ADMIN_ONLY;
  const raw = formObject(formData);
  const parsed = frameworkStageSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const last = must(
    await supabase
      .from('framework_stage')
      .select('position')
      .order('position', { ascending: false })
      .limit(1),
    'framework stages',
  );
  const position = (last[0]?.position ?? 0) + 1;
  if (position > 20) return { error: 'A framework can have up to 20 stages.' };
  const { error } = await supabase
    .from('framework_stage')
    .insert({ ...parsed.data, tenant_id: session.tenantId, position });
  if (error) return { ...dbErrorState(error, 'stage'), values: raw };
  return done();
}

/** Moves a stage one place earlier or later. */
export async function moveFrameworkStage(formData: FormData) {
  const session = await requireSession('/settings/framework');
  const id = formData.get('id');
  const direction = formData.get('direction');
  if (session.role !== 'admin' || !isUuid(id) || (direction !== 'up' && direction !== 'down'))
    return;
  const supabase = await supabaseServer();
  const stages = must(
    await supabase.from('framework_stage').select('id, position').order('position'),
    'framework stages',
  );
  const i = stages.findIndex((s) => s.id === id);
  const j = direction === 'up' ? i - 1 : i + 1;
  const a = stages[i];
  const b = stages[j];
  if (!a || !b) return;
  // Positions are unique, so park one stage out of the way while the two swap.
  for (const [sid, position] of [
    [a.id, 100],
    [b.id, a.position],
    [a.id, b.position],
  ] as const) {
    const { error } = await supabase.from('framework_stage').update({ position }).eq('id', sid);
    if (error) throw new Error(`Could not move the stage (${error.code})`);
  }
  return done();
}

/** Removes a stage. Its tasks stay in programmes, without a stage; ticks keep their wording. */
export async function deleteFrameworkStage(formData: FormData) {
  const session = await requireSession('/settings/framework');
  const id = formData.get('id');
  if (session.role !== 'admin' || !isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('framework_stage').delete().eq('id', id);
  if (error) throw new Error(`Could not remove the stage (${error.code})`);
  return done();
}
