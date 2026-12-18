import type { SupabaseClient } from '@supabase/supabase-js';
import { loadMap, type LoadedMap } from './maps';
import {
  companyRecommendations,
  predictedVsActual,
  type BuildType,
  type CompanyRecommendations,
  type Dismissal,
  type RecSettings,
} from '../recommendations';

function ok<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export async function loadCatalogue(db: SupabaseClient): Promise<BuildType[]> {
  const rows = ok(await db.from('build_type').select('*').order('sort')) as BuildType[];
  return rows.map((r) => ({
    ...r,
    base_ingots: Number(r.base_ingots),
    per_step_ingots: Number(r.per_step_ingots),
    per_system_ingots: Number(r.per_system_ingots),
  }));
}

export async function loadRecSettings(
  db: SupabaseClient,
  organisationId?: string,
): Promise<RecSettings> {
  const [s, org] = await Promise.all([
    db
      .from('framework_setting')
      .select(
        'credit_value_gbp, rec_quick_win_months, rec_bigger_build_months, map_shortlist_threshold, default_credit_unit',
      )
      .single()
      .then(
        (r) =>
          ok(r) as {
            credit_value_gbp: number;
            rec_quick_win_months: number;
            rec_bigger_build_months: number;
            map_shortlist_threshold: number;
            default_credit_unit: number | null;
          },
      ),
    organisationId
      ? db
          .from('organisation')
          .select('credit_unit')
          .eq('id', organisationId)
          .maybeSingle()
          .then((r) => ok(r) as { credit_unit: number | null } | null)
      : Promise.resolve(null),
  ]);
  const unit = Number(org?.credit_unit ?? s.default_credit_unit ?? 1);
  return {
    ingotPricePence: Math.round(Number(s.credit_value_gbp) * 100),
    creditUnit: unit > 0 ? unit : 1,
    quickWinMonths: s.rec_quick_win_months,
    biggerBuildMonths: s.rec_bigger_build_months,
    shortlistThreshold: s.map_shortlist_threshold,
  };
}

export type LoadedRecommendations = CompanyRecommendations & {
  company: { id: string; name: string };
  maps: LoadedMap[];
  catalogue: BuildType[];
  settings: RecSettings;
};

/** One company's "What to build next", read through the person's own access (REQ-129). */
export async function loadCompanyRecommendations(
  db: SupabaseClient,
  orgId: string,
): Promise<LoadedRecommendations | null> {
  const org = ok(
    await db.from('organisation').select('id, name').eq('id', orgId).maybeSingle(),
  ) as { id: string; name: string } | null;
  if (!org) return null;
  const processes = ok(
    await db.from('client_process').select('id').eq('organisation_id', orgId),
  ) as { id: string }[];
  const pids = processes.map((p) => p.id);
  const mapRows = pids.length
    ? (ok(
        await db
          .from('process_map')
          .select('id')
          .in('process_id', pids)
          .eq('kind', 'as_is')
          .order('created_at'),
      ) as { id: string }[])
    : [];
  const [catalogue, settings, dismissals, maps] = await Promise.all([
    loadCatalogue(db),
    loadRecSettings(db, orgId),
    pids.length
      ? db
          .from('rec_dismissal')
          .select('process_id, build_type, reason, signature')
          .in('process_id', pids)
          .then((r) => ok(r) as Dismissal[])
      : Promise.resolve([] as Dismissal[]),
    Promise.all(mapRows.map((m) => loadMap(db, m.id))),
  ]);
  const loaded = maps.filter((m): m is LoadedMap => !!m);
  const recs = companyRecommendations(loaded, catalogue, settings, dismissals);
  return { ...recs, company: org, maps: loaded, catalogue, settings };
}

/** Trial results recorded against opportunities that came from recommendations (REQ-143). */
export async function loadPredictedVsActual(db: SupabaseClient, catalogue: BuildType[]) {
  const rows = ok(
    await db
      .from('trial_result')
      .select('gbp_saved_month, ai_opportunity!inner(rec_build_type, value_gbp_year)')
      .not('opportunity_id', 'is', null)
      .not('ai_opportunity.rec_build_type', 'is', null),
  ) as unknown as {
    gbp_saved_month: number | null;
    ai_opportunity: { rec_build_type: string; value_gbp_year: number | null };
  }[];
  return predictedVsActual(
    rows.map((r) => ({
      buildType: r.ai_opportunity.rec_build_type,
      predictedPerYearPence: Math.round(Number(r.ai_opportunity.value_gbp_year ?? 0) * 100),
      actualPerMonthPence: Math.round(Number(r.gbp_saved_month ?? 0) * 100),
    })),
    catalogue,
  );
}
