import 'server-only';
import type { DealStage } from '@/lib/pipeline';
import { supabaseServer } from '@/lib/supabase/server';
import { must } from './db';

const DEAL_FIELDS =
  'id, title, stage, value_gbp, probability, expected_close, next_step, next_step_on, closed_on, lost_reason, notes, organisation_id, contact_id, enquiry_id, engagement_id, owner_id, created_at, organisation:organisation!deal_tenant_id_organisation_id_fkey(id, name), contact:contact!deal_tenant_id_contact_id_fkey(id, first_name, last_name, email), engagement:engagement!deal_tenant_id_engagement_id_fkey(id, ref, title), owner:app_user!deal_tenant_id_owner_id_fkey(id, display_name)';

/** Deals, newest first, with money as numbers. */
export async function loadDeals(filter: { organisationId?: string; id?: string } = {}) {
  const supabase = await supabaseServer();
  let q = supabase
    .from('deal')
    .select(DEAL_FIELDS)
    .is('archived_at', null)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (filter.organisationId) q = q.eq('organisation_id', filter.organisationId);
  if (filter.id) q = q.eq('id', filter.id);
  return must(await q, 'deals').map((d) => ({
    ...d,
    stage: d.stage as DealStage,
    value_gbp: Number(d.value_gbp),
  }));
}

export type DealRow = Awaited<ReturnType<typeof loadDeals>>[number];

/** Companies and people for the deal form, so the person list can follow the company. */
export async function dealFormOptions() {
  const supabase = await supabaseServer();
  const [orgs, people, users] = await Promise.all([
    supabase
      .from('organisation')
      .select('id, name')
      .is('archived_at', null)
      .order('name')
      .limit(1000),
    supabase
      .from('contact')
      .select('id, first_name, last_name, organisation_id')
      .is('archived_at', null)
      .order('last_name')
      .limit(2000),
    supabase.from('app_user').select('id, display_name').order('display_name'),
  ]);
  return {
    companies: must(orgs, 'companies').map((o) => ({ value: o.id, label: o.name })),
    people: must(people, 'contacts').map((c) => ({
      value: c.id,
      label: `${c.first_name} ${c.last_name}`,
      organisationId: c.organisation_id,
    })),
    users: must(users, 'users').map((u) => ({ value: u.id, label: u.display_name })),
  };
}
