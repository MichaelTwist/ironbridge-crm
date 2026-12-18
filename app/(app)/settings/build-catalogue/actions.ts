'use server';
import { loadCatalogue, loadPredictedVsActual } from '@/lib/data/recommendations';
import { BuildTypeInput, RecLimits } from '@/lib/map-schemas';
import { attempt, db, DbError, getAccess, must, parse } from '@/lib/maps-server';

const back = '/settings/build-catalogue';

/** Save one build type (REQ-128). The database lets admins only. */
export async function saveBuildType(id: string, form: FormData) {
  await attempt(back, async () => {
    const isFix = form.get('fix') === 'yes';
    const v = parse(BuildTypeInput, {
      name: form.get('name'),
      client_wording: form.get('client_wording'),
      work_types: isFix ? [] : form.getAll('work_types').map(String),
      saving_share: isFix ? null : form.get('saving_share'),
      base_ingots: form.get('base_ingots'),
      per_step_ingots: form.get('per_step_ingots'),
      per_system_ingots: form.get('per_system_ingots'),
      min_score: form.get('min_score'),
      min_systems: form.get('min_systems'),
      ai: form.get('ai') === 'on',
      active: isFix ? true : form.get('active') === 'on',
    });
    if (!isFix && v.saving_share === null) throw new DbError('Give a saving share of 1 to 100%.');
    must(await (await db()).from('build_type').update(v).eq('id', id));
  });
}

export async function saveRecLimits(form: FormData) {
  await attempt(back, async () => {
    const a = await getAccess();
    const v = parse(RecLimits, form);
    must(await (await db()).from('framework_setting').update(v).eq('tenant_id', a.tenantId));
  });
}

/** Accept the share suggested by trial results (REQ-143), worked out again on the server. */
export async function acceptSuggestedShare(key: string) {
  await attempt(back, async () => {
    const supabase = await db();
    const cat = await loadCatalogue(supabase);
    const row = (await loadPredictedVsActual(supabase, cat)).find((p) => p.buildType === key);
    if (!row || row.suggestedSharePercent === null)
      throw new DbError('There is no suggestion for that build type.');
    must(
      await supabase
        .from('build_type')
        .update({ saving_share: Math.max(1, row.suggestedSharePercent) })
        .eq('key', key),
    );
  });
}
