import 'server-only';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';

const n = (v: number | string | null) => (v === null ? null : Number(v));

/** A client's four registers, with numbers as numbers. */
export async function loadRegisters(organisationId: string) {
  const supabase = await supabaseServer();
  const [p, c, o, t] = await Promise.all([
    supabase
      .from('client_process')
      .select(
        'id, name, owner_name, description, hours_per_month, cost_per_hour_gbp, waste_percent, status, document_url',
      )
      .eq('organisation_id', organisationId)
      .order('created_at'),
    supabase
      .from('client_compliance_item')
      .select('id, title, area, rag, due_on, owner_name, note')
      .eq('organisation_id', organisationId)
      .order('created_at'),
    supabase
      .from('ai_opportunity')
      .select('id, title, description, process_id, value_gbp_year, effort, risk, status')
      .eq('organisation_id', organisationId)
      .order('created_at'),
    supabase
      .from('trial_result')
      .select(
        'id, title, opportunity_id, measured_on, hours_saved_month, gbp_saved_month, decision, note',
      )
      .eq('organisation_id', organisationId)
      .order('measured_on'),
  ]);
  return {
    processes: must(p, 'processes').map((r) => ({
      ...r,
      hours_per_month: n(r.hours_per_month),
      cost_per_hour_gbp: n(r.cost_per_hour_gbp),
    })),
    compliance: must(c, 'compliance items'),
    opportunities: must(o, 'opportunities').map((r) => ({
      ...r,
      value_gbp_year: n(r.value_gbp_year),
    })),
    trials: must(t, 'trial results').map((r) => ({
      ...r,
      hours_saved_month: n(r.hours_saved_month),
      gbp_saved_month: n(r.gbp_saved_month),
    })),
  };
}
export type Registers = Awaited<ReturnType<typeof loadRegisters>>;
