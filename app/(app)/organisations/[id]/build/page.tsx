import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClientTabs } from '@/components/RecordTabs';
import { RecBands, RecCard } from '@/components/maps/Recommendations';
import {
  Badge,
  Notice,
  PageHeader,
  Panel,
  Tile,
  Tiles,
  btn2Cls,
  btnCls,
  inputCls,
  linkCls,
  formatPence,
  formatPenceWhole,
  ukDateTime,
} from '@/components/maps/kit';
import { canWrite, db, needRead } from '@/lib/maps-server';
import { loadCompanyRecommendations } from '@/lib/data/recommendations';
import { snapshotContent, type Recommendation } from '@/lib/recommendations';
import {
  addRecOpportunity,
  dismissRec,
  draftSummary,
  draftToBe,
  publishRecs,
  undismissRec,
} from './actions';

export const dynamic = 'force-dynamic';

/** "What to build next" for one company (REQ-129 to REQ-141, REQ-147). */
export default async function WhatToBuild({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const a = await needRead('delivery');
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await db();
  const recs = await loadCompanyRecommendations(supabase, id);
  if (!recs) notFound();
  const write = canWrite(a, 'delivery');
  const pids = [...new Set(recs.maps.map((m) => m.process.id))];
  const [opps, snaps, setting, draft, dism] = await Promise.all([
    pids.length
      ? supabase
          .from('ai_opportunity')
          .select('process_id, rec_build_type')
          .not('rec_build_type', 'is', null)
          .in('process_id', pids)
      : Promise.resolve({ data: [] }),
    supabase
      .from('rec_snapshot')
      .select('id, created_at, signature, summary, summary_draft_id')
      .eq('organisation_id', id)
      .order('created_at', { ascending: false }),
    supabase.from('framework_setting').select('credit_name').maybeSingle(),
    sp.draft
      ? supabase
          .from('rec_summary_draft')
          .select('id, body, model, created_at')
          .eq('id', sp.draft)
          .eq('organisation_id', id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    pids.length
      ? supabase
          .from('rec_dismissal')
          .select('process_id, build_type, created_at, created_by')
          .in('process_id', pids)
      : Promise.resolve({ data: [] }),
  ]);
  const dRows = (dism.data ?? []) as {
    process_id: string;
    build_type: string;
    created_at: string;
    created_by: string | null;
  }[];
  const people = dRows.length
    ? (((
        await supabase
          .from('app_user')
          .select('id, display_name')
          .in(
            'id',
            dRows.map((x) => x.created_by).filter((x): x is string => !!x),
          )
      ).data ?? []) as { id: string; display_name: string }[])
    : [];
  const dismissedBy = new Map(
    dRows.map((x) => [
      `${x.process_id}|${x.build_type}`,
      `${people.find((p) => p.id === x.created_by)?.display_name ?? 'Someone'}, ${ukDateTime(x.created_at)}`,
    ]),
  );

  const inOpps = new Set(
    ((opps.data ?? []) as { process_id: string; rec_build_type: string }[]).map(
      (o) => `${o.process_id}|${o.rec_build_type}`,
    ),
  );
  const latest = (snaps.data ?? [])[0] as
    { id: string; created_at: string; signature: string; summary: string | null } | undefined;
  const creditName = (setting.data as { credit_name: string } | null)?.credit_name ?? 'Ingots';
  const byKey = new Map(recs.list.map((r) => [`${r.process}|${r.buildType}`, r]));
  const content = snapshotContent(recs.company.name, recs.list);
  const d = draft.data as { id: string; body: string; model: string; created_at: string } | null;

  const links = (r: Recommendation) =>
    r.stepIds.map((sid, i) => ({
      name: r.steps[i]!,
      href: `/maps/${r.mapId}?tab=swimlane&step=${sid}`,
    }));

  const actions = (r: Recommendation) =>
    write ? (
      <>
        {inOpps.has(`${r.processId}|${r.buildType}`) ? (
          <Badge tone="good">In AI opportunities</Badge>
        ) : (
          <form action={addRecOpportunity.bind(null, id, r.processId, r.buildType)}>
            <button className={btn2Cls}>Add to AI opportunities</button>
          </form>
        )}
        {r.band !== 'fix_first' ? (
          <form action={draftToBe.bind(null, id, r.processId, r.buildType)}>
            <button className={btn2Cls}>Draft the to be map</button>
          </form>
        ) : null}
        <details>
          <summary className={`${btn2Cls} cursor-pointer list-none`}>Dismiss</summary>
          <form
            action={dismissRec.bind(null, id, r.processId, r.buildType)}
            className="mt-2 flex flex-wrap items-end gap-2"
          >
            <label className="text-xs">
              Why are you dismissing it?
              <input name="reason" required maxLength={500} className={`${inputCls} w-72`} />
            </label>
            <button className={btnCls}>Dismiss</button>
          </form>
        </details>
      </>
    ) : null;

  return (
    <>
      <PageHeader
        title="What to build next"
        sub={
          <>
            <Link href={`/organisations/${id}`} className={linkCls}>
              {recs.company.name}
            </Link>{' '}
            · worked out from the checked and published “as is” process maps
          </>
        }
        actions={
          latest ? (
            <Link href={`/organisations/${id}/build/print`} className={btn2Cls}>
              PDF pack (published list)
            </Link>
          ) : null
        }
      />
      <ClientTabs id={id} current="build" />
      {sp.error ? <Notice tone="bad">{sp.error}</Notice> : null}
      {sp.published ? <Notice tone="good">Published to the client’s portal.</Notice> : null}
      {latest && latest.signature !== recs.signature ? (
        <Notice tone="warn">
          Out of date since you published on {ukDateTime(latest.created_at)}. The client still sees
          that version until you publish again.
        </Notice>
      ) : null}

      {!recs.hasMaps ? (
        <Panel>
          <p className="text-sm">
            Map a process first. Recommendations come from checked or published “as is” maps.
          </p>
          <p className="mt-2 text-sm">
            <Link href={`/organisations/${id}/summary`} className={linkCls}>
              Go to the company’s processes
            </Link>
          </p>
        </Panel>
      ) : (
        <>
          <Tiles>
            <Tile
              label="Saving per year"
              value={formatPenceWhole(content.totals.savingPerYearPence)}
            />
            <Tile
              label="Hours saved a month"
              value={content.totals.hoursSavedPerMonth.toFixed(2)}
            />
            <Tile label="Quick wins" value={content.totals.quickWins} />
            <Tile label="Fix first" value={content.totals.fixFirst} />
          </Tiles>
          <RecBands
            recs={recs.list}
            card={(c) => {
              const r = byKey.get(`${c.process}|${c.buildType}`)!;
              return (
                <RecCard
                  r={r}
                  extras={{ ingots: r.ingots, creditName, stepLinks: links(r) }}
                  actions={actions(r)}
                />
              );
            }}
          />
          <Panel title={`Dismissed (${recs.dismissed.length})`}>
            {recs.dismissed.length ? (
              <ul className="space-y-2 text-sm">
                {recs.dismissed.map((r) => (
                  <li key={`${r.processId}|${r.buildType}`} className="flex flex-wrap gap-2">
                    <span>
                      <strong>
                        {r.buildName}: {r.process}
                      </strong>{' '}
                      ({formatPence(r.savingPerYearPence)} per year). Reason: {r.reason}{' '}
                      <span className="text-muted">
                        ({dismissedBy.get(`${r.processId}|${r.buildType}`) ?? ''})
                      </span>
                    </span>
                    {write ? (
                      <form action={undismissRec.bind(null, id, r.processId, r.buildType)}>
                        <button className={linkCls}>Bring it back</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nothing dismissed.</p>
            )}
          </Panel>
          {write ? (
            <Panel title="Publish to the client" id="publish">
              <p className="mb-2 text-sm">
                The client sees nothing until you publish. Publishing saves today’s list as a dated
                copy in their portal; it can’t be changed afterwards.
              </p>
              {!d ? (
                <form action={draftSummary.bind(null, id)} className="mb-3">
                  <button className={btn2Cls}>Ask Rivet to draft a summary</button>
                </form>
              ) : null}
              <form action={publishRecs.bind(null, id)} className="space-y-2">
                {d ? (
                  <>
                    <input type="hidden" name="draft_id" value={d.id} />
                    <p className="text-xs text-muted">
                      <Badge tone="info">Drafted by Rivet</Badge> Check and edit it, then publish.
                      Rivet’s original stays on record.
                    </p>
                  </>
                ) : null}
                <label className="block text-sm">
                  Summary for the client (optional)
                  <textarea
                    name="summary"
                    rows={5}
                    maxLength={4000}
                    defaultValue={d?.body ?? ''}
                    className={inputCls}
                  />
                </label>
                {d ? (
                  <label className="flex items-center gap-1 text-sm">
                    <input type="checkbox" name="confirm_summary" /> I have checked this summary
                  </label>
                ) : null}
                <button className={btnCls}>Publish to client</button>
              </form>
              {(snaps.data ?? []).length ? (
                <p className="mt-3 text-xs text-muted">
                  Published:{' '}
                  {(snaps.data as { id: string; created_at: string }[])
                    .map((s) => ukDateTime(s.created_at))
                    .join(', ')}
                </p>
              ) : null}
            </Panel>
          ) : null}
        </>
      )}
    </>
  );
}
