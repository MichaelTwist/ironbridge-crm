import type { SupabaseClient } from '@supabase/supabase-js';
import { readFigures, type Lane, type MapFigures, type Step } from '../maps';

export type MapRow = {
  id: string;
  process_id: string;
  kind: 'as_is' | 'to_be';
  title: string;
  status: 'draft' | 'checked' | 'published';
  copied_from: string | null;
  published_on: string | null;
};

export type LoadedMap = {
  map: MapRow;
  process: { id: string; name: string; organisation_id: string; company: string };
  lanes: Lane[];
  steps: Step[];
  figures: MapFigures;
};

/** One map with its lanes, steps (with branches) and figures, read through the person's own access. */
export async function loadMap(db: SupabaseClient, mapId: string): Promise<LoadedMap | null> {
  const m = await db
    .from('process_map')
    .select('id, process_id, kind, title, status, copied_from, published_on')
    .eq('id', mapId)
    .maybeSingle();
  if (m.error) throw new Error(m.error.message);
  if (!m.data) return null;
  const map = m.data as MapRow;
  const [p, l, s, b, f] = await Promise.all([
    db
      .from('client_process')
      .select('id, name, organisation_id, organisation(name)')
      .eq('id', map.process_id)
      .single(),
    db.from('map_lane').select('id, name, kind, hourly_cost').eq('map_id', mapId).order('sort'),
    db.from('map_step').select('*').eq('map_id', mapId).order('sort'),
    db
      .from('map_branch')
      .select('step_id, to_step_id, label, share, sort')
      .eq('map_id', mapId)
      .order('sort'),
    db.rpc('map_figures', { p_map: mapId }),
  ]);
  for (const r of [p, l, s, b, f]) if (r.error) throw new Error(r.error.message);
  const proc = p.data as unknown as {
    id: string;
    name: string;
    organisation_id: string;
    organisation: { name: string } | null;
  };
  const branches = (b.data ?? []) as {
    step_id: string;
    to_step_id: string;
    label: string;
    share: number;
  }[];
  return {
    map,
    process: {
      id: proc.id,
      name: proc.name,
      organisation_id: proc.organisation_id,
      company: proc.organisation?.name ?? '',
    },
    lanes: ((l.data ?? []) as Lane[]).map((x) => ({ ...x, hourly_cost: Number(x.hourly_cost) })),
    steps: ((s.data ?? []) as Omit<Step, 'branches'>[]).map((x) => ({
      ...x,
      hourly_cost: x.hourly_cost == null ? null : Number(x.hourly_cost),
      branches: branches
        .filter((br) => br.step_id === x.id)
        .map((br) => ({ label: br.label, share: br.share, to: br.to_step_id })),
    })),
    figures: readFigures(f.data),
  };
}
