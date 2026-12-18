import 'server-only';
import { cache } from 'react';
import { must } from '@/lib/data/db';
import type { FrameworkStage, GateTemplate, TaskTemplate } from '@/lib/framework';
import { supabaseServer } from '@/lib/supabase/server';

export type GateItem = GateTemplate;
export type CreditSettings = {
  credit_name: string;
  credit_value_gbp: number;
  credits_per_hour: number;
  credit_expiry_months: number;
  low_balance_percent: number;
  /** Every charge is rounded up to this, unless the client has its own unit. */
  default_credit_unit: number;
};
export type Framework = {
  name: string;
  credits: CreditSettings;
  stages: FrameworkStage[];
  gateItems: GateItem[];
  templates: (TaskTemplate & { id: string })[];
};

/** The tenant's framework (FORGE to begin with), as set in Settings. */
export async function loadFramework(): Promise<Framework> {
  const supabase = await supabaseServer();
  const [setting, stages, gates, templates] = await Promise.all([
    supabase
      .from('framework_setting')
      .select(
        'name, credit_name, credit_value_gbp, credits_per_hour, credit_expiry_months, low_balance_percent, default_credit_unit',
      )
      .maybeSingle(),
    supabase
      .from('framework_stage')
      .select('id, position, name, summary, starts_with_previous')
      .order('position'),
    supabase
      .from('framework_gate_item')
      .select('id, stage_id, body, sort_order, duration_days, credits')
      .order('sort_order')
      .order('created_at'),
    supabase
      .from('framework_task_template')
      .select('id, stage_id, name, duration_days, sort_order, credits')
      .order('sort_order')
      .order('created_at'),
  ]);
  const set = must(setting, 'framework');
  return {
    name: set?.name ?? 'Framework',
    credits: {
      credit_name: set?.credit_name ?? 'Credits',
      credit_value_gbp: Number(set?.credit_value_gbp ?? 100),
      credits_per_hour: Number(set?.credits_per_hour ?? 1),
      credit_expiry_months: set?.credit_expiry_months ?? 12,
      low_balance_percent: set?.low_balance_percent ?? 25,
      default_credit_unit: Number(set?.default_credit_unit ?? 1),
    },
    stages: must(stages, 'framework stages'),
    gateItems: must(gates, 'gate checklists').map((g) => ({ ...g, credits: Number(g.credits) })),
    templates: must(templates, 'standard tasks').map((t) => ({ ...t, credits: Number(t.credits) })),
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

/** The tenant's name for credits (Ingots unless renamed in Settings), read once per request. */
export const loadCreditName = cache(async (): Promise<string> => {
  const supabase = await supabaseServer();
  const { data } = await supabase.from('framework_setting').select('credit_name').maybeSingle();
  return data?.credit_name ?? 'Credits';
});
