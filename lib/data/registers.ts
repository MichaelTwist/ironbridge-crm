import 'server-only';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';

const n = (v: number | string | null) => (v === null ? null : Number(v));

/** A client's four registers, with numbers as numbers. */
export async function loadRegisters(organisationId: string) {
  const supabase = await supabaseServer();
  const [p, c, o, t, m] = await Promise.all([
    supabase
      .from('client_process')
      .select(
        'id, name, owner_name, description, hours_per_month, cost_per_hour_gbp, waste_percent, status, document_url, map_waste_gbp_year, map_saving_gbp_year, map_saving_hours_month',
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
    supabase
      .from('process_map')
      .select('id, process_id, kind, title, status, client_process!inner(organisation_id)')
      .eq('client_process.organisation_id', organisationId)
      .order('created_at'),
  ]);
  return {
    processes: must(p, 'processes').map((r) => ({
      ...r,
      hours_per_month: n(r.hours_per_month),
      cost_per_hour_gbp: n(r.cost_per_hour_gbp),
      map_waste_gbp_year: n(r.map_waste_gbp_year),
      map_saving_gbp_year: n(r.map_saving_gbp_year),
      map_saving_hours_month: n(r.map_saving_hours_month),
    })),
    compliance: must(c, 'compliance items'),
    opportunities: must(o, 'opportunities').map((r) => ({
      ...r,
      value_gbp_year: n(r.value_gbp_year),
    })),
    // Process maps by process (empty for someone without Delivery access).
    maps: (m.data ?? []).map((x) => ({
      id: x.id,
      process_id: x.process_id,
      kind: x.kind,
      title: x.title,
      status: x.status,
    })),
    trials: must(t, 'trial results').map((r) => ({
      ...r,
      hours_saved_month: n(r.hours_saved_month),
      gbp_saved_month: n(r.gbp_saved_month),
    })),
  };
}
export type Registers = Awaited<ReturnType<typeof loadRegisters>>;
