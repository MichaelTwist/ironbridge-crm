import 'server-only';
import { must } from './db';
import { supabaseServer } from '@/lib/supabase/server';

/** Choices for "link to…" dropdowns: current (not archived) records only. */
export async function organisationOptions() {
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('organisation')
      .select('id, name')
      .is('archived_at', null)
      .order('name')
      .limit(1000),
    'organisations',
  );
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function contactOptions() {
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('contact')
      .select(
        'id, first_name, last_name, organisation_id, organisation:organisation!contact_tenant_id_organisation_id_fkey(name)',
      )
      .is('archived_at', null)
      .order('last_name')
      .limit(1000),
    'contacts',
  );
  return rows.map((r) => ({
    value: r.id,
    label: `${r.first_name} ${r.last_name}${r.organisation ? ` (${r.organisation.name})` : ''}`,
    group: r.organisation_id,
  }));
}

export async function engagementOptions() {
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('engagement')
      .select('id, ref, title, organisation_id')
      .is('archived_at', null)
      .order('ref', { ascending: false })
      .limit(1000),
    'engagements',
  );
  return rows.map((r) => ({ value: r.id, label: `${r.ref} ${r.title}`, group: r.organisation_id }));
}

/** People who can sign in, for task owners. */
export async function userOptions() {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('app_user')
    .select('id, display_name')
    .order('display_name');
  if (error) throw new Error(`Could not load users (${error.code})`);
  return data.map((u) => ({ value: u.id, label: u.display_name }));
}
