'use server';
import { attempt, parse, DbError, must, db, getAccess } from '@/lib/maps-server';
import { loadMap } from '@/lib/data/maps';
import { moveWithinLane } from '@/lib/maps';
import { MapStepsInput, MapTitle, ShortlistThreshold } from '@/lib/map-schemas';

const back = (id: string, tab = 'steps') => `/maps/${id}?tab=${tab}`;

/** A new "as is" map for a register entry (REQ-105), with one lane to start typing into. */
export async function createMap(processId: string, from: string) {
  await attempt(from, async () => {
    const a = await getAccess();
    const supabase = await db();
    const p = must(
      await supabase.from('client_process').select('name').eq('id', processId).single(),
    ) as { name: string };
    const m = must(
      await supabase
        .from('process_map')
        .insert({
          tenant_id: a.tenantId,
          process_id: processId,
          kind: 'as_is',
          title: `${p.name}: as is`,
        })
        .select('id')
        .single(),
    ) as { id: string };
    must(
      await supabase.rpc('save_map_steps', {
        p_map: m.id,
        p_lanes: [{ name: 'First role', kind: 'role', hourly_cost: 0 }],
        p_steps: [],
      }),
    );
    return back(m.id);
  });
}

/** The whole step list, saved in one go (REQ-111). The database checks everything again. */
export async function saveSteps(mapId: string, form: FormData) {
  await attempt(back(mapId), async () => {
    let raw: unknown;
    try {
      raw = JSON.parse(String(form.get('payload') ?? ''));
    } catch {
      throw new DbError('The step list could not be read. Please try again.');
    }
    const v = parse(MapStepsInput, raw as Record<string, unknown>);
    for (const [i, s] of v.steps.entries()) {
      if (s.lane >= v.lanes.length) throw new DbError(`Step ${i + 1} has no lane.`);
      for (const b of s.branches)
        if (b.to >= v.steps.length) throw new DbError(`A branch of step ${i + 1} goes nowhere.`);
    }
    must(
      await (
        await db()
      ).rpc('save_map_steps', {
        p_map: mapId,
        p_lanes: v.lanes,
        p_steps: v.steps,
      }),
    );
    const t = String(form.get('title') ?? '').trim();
    if (t) {
      const { title } = parse(MapTitle, { title: t });
      must(await (await db()).from('process_map').update({ title }).eq('id', mapId));
    }
  });
}

export async function setMapStatus(mapId: string, status: 'draft' | 'checked' | 'published') {
  await attempt(back(mapId, 'steps'), async () => {
    if (!['draft', 'checked', 'published'].includes(status)) throw new DbError('Unknown status.');
    must(
      await (
        await db()
      )
        .from('process_map')
        .update({ status, published_on: status === 'published' ? undefined : null })
        .eq('id', mapId),
    );
  });
}

/** "Make a to be copy" (REQ-115). */
export async function copyToBe(mapId: string) {
  await attempt(back(mapId), async () => {
    const id = must(
      await (await db()).rpc('copy_process_map', { p_map: mapId, p_title: '' }),
    ) as string;
    return back(id);
  });
}

/** "Add to AI opportunities" (REQ-116): the step's yearly cost becomes the value. */
export async function addOpportunity(mapId: string, stepId: string) {
  await attempt(back(mapId, 'steps'), async () => {
    must(await (await db()).rpc('add_step_opportunity', { p_step: stepId }));
    return `${back(mapId, 'steps')}&added=${stepId}`;
  });
}

/** Drag (or the arrow buttons) in the drawing: move a step earlier or later within its lane (REQ-112). */
export async function moveStep(mapId: string, stepId: string, by: number) {
  await attempt(`${back(mapId, 'swimlane')}&step=${stepId}`, async () => {
    const supabase = await db();
    const m = await loadMap(supabase, mapId);
    if (!m) throw new DbError('Map not found.');
    let steps = m.steps;
    const dir = by < 0 ? -1 : 1;
    for (let k = 0; k < Math.min(Math.abs(by), 50); k++) steps = moveWithinLane(steps, stepId, dir);
    const index = new Map(steps.map((s, i) => [s.id, i]));
    const laneIndex = new Map(m.lanes.map((l, i) => [l.id, i]));
    must(
      await supabase.rpc('save_map_steps', {
        p_map: mapId,
        p_lanes: m.lanes,
        p_steps: steps.map((s) => ({
          ...s,
          lane: laneIndex.get(s.lane_id),
          branches: s.branches.map((b) => ({ ...b, to: index.get(b.to) })),
        })),
      }),
    );
  });
}

/** Admin setting: the automation shortlist threshold (T30). */
export async function saveShortlistThreshold(form: FormData) {
  await attempt('/settings/framework', async () => {
    const a = await getAccess();
    const v = parse(ShortlistThreshold, form);
    must(await (await db()).from('framework_setting').update(v).eq('tenant_id', a.tenantId));
    return '/settings/framework?saved=1';
  });
}
