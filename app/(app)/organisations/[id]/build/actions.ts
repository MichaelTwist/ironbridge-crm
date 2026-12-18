'use server';
import { draftRecSummary } from '@/lib/assistant/rec-summary-run';
import { loadCompanyRecommendations } from '@/lib/data/recommendations';
import { DismissInput, SummaryInput } from '@/lib/map-schemas';
import { attempt, db, DbError, getAccess, must, parse } from '@/lib/maps-server';
import { OPPORTUNITY_RISK, opportunityEffort, snapshotContent } from '@/lib/recommendations';

const back = (orgId: string) => `/organisations/${orgId}/build`;

/** Works the list out again on the server: nothing about a recommendation comes from the browser. */
async function find(orgId: string, processId: string, buildType: string) {
  const recs = await loadCompanyRecommendations(await db(), orgId);
  const r = [...(recs?.list ?? []), ...(recs?.dismissed ?? [])].find(
    (x) => x.processId === processId && x.buildType === buildType,
  );
  if (!r) throw new DbError('That recommendation has changed. Please look at the list again.');
  return r;
}

/** "Add to AI opportunities" (REQ-136): one per recommendation, however often it is pressed. */
export async function addRecOpportunity(orgId: string, processId: string, buildType: string) {
  await attempt(back(orgId), async () => {
    const r = await find(orgId, processId, buildType);
    must(
      await (
        await db()
      ).rpc('add_recommendation_opportunity', {
        p_process: r.processId,
        p_build_type: r.buildType,
        p_idea: `${r.buildName}: ${r.process}`,
        p_value: r.savingPerYearPence / 100,
        p_effort: opportunityEffort(r.ingots),
        p_risk: OPPORTUNITY_RISK[r.risk],
      }),
    );
    return `${back(orgId)}?added=${encodeURIComponent(`${processId}|${buildType}`)}`;
  });
}

/** "Draft the to be map" (REQ-137): a "to be" copy with the build applied, opened for editing. */
export async function draftToBe(orgId: string, processId: string, buildType: string) {
  await attempt(back(orgId), async () => {
    const r = await find(orgId, processId, buildType);
    if (r.savingShare === null) throw new DbError('Fix first is a process change, not a build.');
    const id = must(
      await (
        await db()
      ).rpc('draft_to_be_from_recommendation', {
        p_map: r.mapId,
        p_steps: r.stepIds,
        p_share: r.savingShare,
        p_title: `${r.process}: to be (${r.buildName})`,
      }),
    ) as string;
    return `/maps/${id}?tab=compare`;
  });
}

/** Dismiss with a reason (REQ-135); it stays dismissed until the steps behind it change. */
export async function dismissRec(
  orgId: string,
  processId: string,
  buildType: string,
  form: FormData,
) {
  await attempt(back(orgId), async () => {
    const { reason } = parse(DismissInput, form);
    const r = await find(orgId, processId, buildType);
    const a = await getAccess();
    const supabase = await db();
    must(
      await supabase
        .from('rec_dismissal')
        .delete()
        .eq('process_id', r.processId)
        .eq('build_type', r.buildType),
    );
    must(
      await supabase.from('rec_dismissal').insert({
        tenant_id: a.tenantId,
        process_id: r.processId,
        build_type: r.buildType,
        reason,
        signature: r.signature,
        step_ids: r.stepIds,
      }),
    );
  });
}

export async function undismissRec(orgId: string, processId: string, buildType: string) {
  await attempt(back(orgId), async () => {
    must(
      await (
        await db()
      )
        .from('rec_dismissal')
        .delete()
        .eq('process_id', processId)
        .eq('build_type', buildType),
    );
  });
}

/**
 * Rivet drafts a summary from this company's list only (REQ-141, REQ-142). The draft is kept
 * unedited; the person edits and confirms it when publishing.
 */
export async function draftSummary(orgId: string) {
  await attempt(back(orgId), async () => {
    const recs = await loadCompanyRecommendations(await db(), orgId);
    if (!recs || !recs.list.length) throw new DbError('There is nothing to summarise yet.');
    const content = snapshotContent(recs.company.name, recs.list);
    const sent = {
      company: content.company,
      recommendations: content.recommendations.map((r) => ({
        band: r.band,
        rank: r.rank,
        buildName: r.buildName,
        process: r.process,
        savingPerYearPence: r.savingPerYearPence,
        paybackMonths: r.paybackMonths,
        aiImpactAssessmentNeeded: r.aiImpactAssessmentNeeded,
      })),
      totals: content.totals,
    };
    const { body, model } = await draftRecSummary(sent);
    const a = await getAccess();
    const row = must(
      await (
        await db()
      )
        .from('rec_summary_draft')
        .insert({
          tenant_id: a.tenantId,
          organisation_id: orgId,
          model,
          sent,
          body,
        })
        .select('id')
        .single(),
    ) as { id: string };
    return `${back(orgId)}?draft=${row.id}#publish`;
  });
}

/** "Publish to client" (REQ-138): a dated, permanent snapshot worked out on the server. */
export async function publishRecs(orgId: string, form: FormData) {
  await attempt(back(orgId), async () => {
    const { summary } = parse(SummaryInput, form);
    const draftId = String(form.get('draft_id') ?? '') || null;
    if (draftId && (!summary || form.get('confirm_summary') !== 'on'))
      throw new DbError(
        'Check Rivet’s summary, edit it if you like, and tick “I have checked this summary” before publishing.',
      );
    const recs = await loadCompanyRecommendations(await db(), orgId);
    if (!recs || !recs.hasMaps) throw new DbError('Map a process first.');
    const a = await getAccess();
    must(
      await (await db()).from('rec_snapshot').insert({
        tenant_id: a.tenantId,
        organisation_id: orgId,
        content: snapshotContent(recs.company.name, recs.list),
        signature: recs.signature,
        summary: summary || null,
        summary_draft_id: draftId,
      }),
    );
    return `${back(orgId)}?published=1`;
  });
}
