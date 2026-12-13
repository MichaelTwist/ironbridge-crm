'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { openEnds, planFramework } from '@/lib/framework';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * Adds the chosen stages' standard tasks and gate milestones to the engagement's programme,
 * carrying on from wherever the programme currently ends.
 */
export async function applyFramework(formData: FormData) {
  const session = await requireWriter();
  const engagementId = formData.get('engagement_id');
  if (!isUuid(engagementId)) redirect('/engagements');
  const chosen = new Set(formData.getAll('stage').filter(isUuid));
  const back = `/engagements/${engagementId}/framework`;
  if (chosen.size === 0) redirect(`${back}?error=choose`);

  const f = await loadFramework();
  const stages = f.stages.filter((s) => chosen.has(s.id));
  const supabase = await supabaseServer();
  const existing = must(
    await supabase
      .from('programme_task')
      .select('id, sort_order')
      .eq('engagement_id', engagementId)
      .order('sort_order'),
    'programme',
  );
  const links = must(
    await supabase
      .from('programme_link')
      .select('predecessor_id, successor_id')
      .eq('engagement_id', engagementId),
    'programme links',
  );
  const plan = planFramework(
    stages,
    f.templates,
    openEnds(
      existing.map((t) => t.id),
      links,
    ),
    f.gateItems,
  );
  if (plan.length === 0) redirect(back);

  let order = existing.reduce((m, t) => Math.max(m, t.sort_order), 0);
  const { data: inserted, error } = await supabase
    .from('programme_task')
    .insert(
      plan.map((t) => ({
        tenant_id: session.tenantId,
        engagement_id: engagementId,
        stage_id: t.stageId,
        name: t.name,
        duration_days: t.durationDays,
        credits: t.credits,
        gate_item_id: t.gateItemId,
        sort_order: ++order,
      })),
    )
    .select('id, sort_order');
  if (error) throw new Error(`Could not add the framework tasks (${error.code})`);

  // Rows come back in insert order; match them to the plan by their sort order to be sure.
  const first = order - plan.length + 1;
  const idOf = new Map<string, string>();
  for (const row of inserted) {
    const p = plan[row.sort_order - first];
    if (p) idOf.set(p.key, row.id);
  }
  const resolve = (k: string) => idOf.get(k) ?? k;
  const newLinks = plan.flatMap((t) =>
    t.follows.map((f) => ({
      tenant_id: session.tenantId,
      engagement_id: engagementId,
      predecessor_id: resolve(f),
      successor_id: resolve(t.key),
    })),
  );
  if (newLinks.length) {
    const { error: linkError } = await supabase.from('programme_link').insert(newLinks);
    if (linkError) throw new Error(`Could not link the framework tasks (${linkError.code})`);
  }
  revalidatePath(`/engagements/${engagementId}`, 'layout');
  redirect(`${back}?applied=1`);
}

/** Ticks or unticks a gate checklist item on an engagement. */
export async function setGateCheck(formData: FormData) {
  const session = await requireWriter();
  const engagementId = formData.get('engagement_id');
  const itemId = formData.get('gate_item_id');
  const tick = formData.get('tick') === 'true';
  if (!isUuid(engagementId) || !isUuid(itemId)) return;
  const supabase = await supabaseServer();
  if (tick) {
    const item = must(
      await supabase
        .from('framework_gate_item')
        .select('id, stage_id, body')
        .eq('id', itemId)
        .maybeSingle(),
      'gate item',
    );
    if (!item) return;
    const { error } = await supabase.from('engagement_gate_check').insert({
      tenant_id: session.tenantId,
      engagement_id: engagementId,
      gate_item_id: item.id,
      stage_id: item.stage_id,
      body: item.body,
    });
    // Ticked twice (two tabs): the tick is already there, which is what was wanted.
    if (error && error.code !== '23505') throw new Error(`Could not tick the item (${error.code})`);
  } else {
    const { error } = await supabase
      .from('engagement_gate_check')
      .delete()
      .eq('engagement_id', engagementId)
      .eq('gate_item_id', itemId);
    if (error) throw new Error(`Could not untick the item (${error.code})`);
  }
  revalidatePath(`/engagements/${engagementId}`, 'layout');
}
