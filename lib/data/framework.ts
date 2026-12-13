import 'server-only';
import { must } from '@/lib/data/db';
import type { FrameworkStage, TaskTemplate } from '@/lib/framework';
import { supabaseServer } from '@/lib/supabase/server';

export type GateItem = { id: string; stage_id: string; body: string; sort_order: number };
export type Framework = {
  name: string;
  stages: FrameworkStage[];
  gateItems: GateItem[];
  templates: (TaskTemplate & { id: string })[];
};

/** The tenant's framework (FORGE to begin with), as set in Settings. */
export async function loadFramework(): Promise<Framework> {
  const supabase = await supabaseServer();
  const [setting, stages, gates, templates] = await Promise.all([
    supabase.from('framework_setting').select('name').maybeSingle(),
    supabase
      .from('framework_stage')
      .select('id, position, name, summary, starts_with_previous')
      .order('position'),
    supabase
      .from('framework_gate_item')
      .select('id, stage_id, body, sort_order')
      .order('sort_order')
      .order('created_at'),
    supabase
      .from('framework_task_template')
      .select('id, stage_id, name, duration_days, sort_order')
      .order('sort_order')
      .order('created_at'),
  ]);
  return {
    name: must(setting, 'framework')?.name ?? 'Framework',
    stages: must(stages, 'framework stages'),
    gateItems: must(gates, 'gate checklists'),
    templates: must(templates, 'standard tasks'),
  };
}

export type GateCheck = {
  id: string;
  gate_item_id: string | null;
  stage_id: string | null;
  body: string;
  created_at: string;
  created_by: string | null;
};

/** Gate items ticked on an engagement. */
export async function loadGateChecks(engagementId: string): Promise<GateCheck[]> {
  const supabase = await supabaseServer();
  return must(
    await supabase
      .from('engagement_gate_check')
      .select('id, gate_item_id, stage_id, body, created_at, created_by')
      .eq('engagement_id', engagementId)
      .order('created_at'),
    'gate checks',
  );
}
