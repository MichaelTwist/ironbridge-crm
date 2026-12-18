import { redirect } from 'next/navigation';
import {
  Field,
  Notice,
  PageHeader,
  Panel,
  btnCls,
  formatPence,
  inputCls,
} from '@/components/maps/kit';
import { requireSession } from '@/lib/auth/session';
import { loadCatalogue, loadPredictedVsActual } from '@/lib/data/recommendations';
import { WORK_TYPES } from '@/lib/maps';
import { db } from '@/lib/maps-server';
import { acceptSuggestedShare, saveBuildType, saveRecLimits } from './actions';

export const metadata = { title: 'Build catalogue' };

/** The build types HQ recommends from, the payback limits, and predicted against actual (REQ-128, REQ-131, REQ-143). */
export default async function BuildTypes({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const session = await requireSession('/settings/build-catalogue');
  if (session.role !== 'admin') redirect('/home');
  const sp = await searchParams;
  const supabase = await db();
  const [cat, setting] = await Promise.all([
    loadCatalogue(supabase),
    supabase
      .from('framework_setting')
      .select('rec_quick_win_months, rec_bigger_build_months, credit_name')
      .maybeSingle(),
  ]);
  const pva = await loadPredictedVsActual(supabase, cat);
  const credit = (setting.data?.credit_name as string | undefined) ?? 'Ingots';
  return (
    <>
      <PageHeader
        title="Build catalogue"
        sub={`What “What to build next” can recommend. Steps match the first build type, in this order, whose work types include theirs. Each build’s ${credit} are rounded up to the client’s charging unit (whole ${credit} unless set on the client).`}
      />
      {sp.error ? <Notice tone="bad">{sp.error}</Notice> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Payback limits">
          <form action={saveRecLimits}>
            <Field
              label="Quick wins pay back within (months)"
              name="rec_quick_win_months"
              type="number"
              defaultValue={setting.data?.rec_quick_win_months}
            />
            <Field
              label="Bigger builds pay back within (months)"
              name="rec_bigger_build_months"
              type="number"
              defaultValue={setting.data?.rec_bigger_build_months}
              hint="Anything slower goes under Not yet."
            />
            <button className={btnCls}>Save</button>
          </form>
        </Panel>
        <Panel title="Predicted against actual">
          {pva.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="p-1">Build type</th>
                  <th className="p-1">Trials</th>
                  <th className="p-1">Predicted per year</th>
                  <th className="p-1">Actual per year</th>
                  <th className="p-1">Share now</th>
                  <th className="p-1">Suggested</th>
                </tr>
              </thead>
              <tbody>
                {pva.map((p) => (
                  <tr key={p.buildType} className="border-t border-line">
                    <td className="p-1">
                      {cat.find((c) => c.key === p.buildType)?.name ?? p.buildType}
                    </td>
                    <td className="p-1">{p.trials}</td>
                    <td className="p-1">{formatPence(p.predictedPerYearPence)}</td>
                    <td className="p-1">{formatPence(p.actualPerYearPence)}</td>
                    <td className="p-1">{p.currentSharePercent}%</td>
                    <td className="p-1">
                      {p.suggestedSharePercent === null ? (
                        <span className="text-muted">Needs 2 or more trials</span>
                      ) : p.suggestedSharePercent === p.currentSharePercent ? (
                        `${p.suggestedSharePercent}% (no change)`
                      ) : (
                        <form action={acceptSuggestedShare.bind(null, p.buildType)}>
                          {p.suggestedSharePercent}% <button className={btnCls}>Accept</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted">
              No trial results yet against opportunities that came from a recommendation.
            </p>
          )}
        </Panel>
      </div>
      {cat.map((t) => {
        const fix = t.key === 'fix_first';
        return (
          <Panel key={t.key} title={t.name} id={`bt-${t.key}`}>
            <form
              action={saveBuildType.bind(null, t.id ?? '')}
              className="grid gap-2 md:grid-cols-2"
            >
              {fix ? <input type="hidden" name="fix" value="yes" /> : null}
              <Field label="Name" name="name" defaultValue={t.name} required />
              <Field
                label="Client wording"
                name="client_wording"
                type="textarea"
                rows={2}
                defaultValue={t.client_wording}
                required
              />
              {fix ? (
                <p className="text-sm text-muted md:col-span-2">
                  Fix first is part of the rules (process first): waste steps, and needed steps with
                  50% or more waste that don’t reach the automation shortlist. Its saving is their
                  waste. It can’t be switched off.
                </p>
              ) : (
                <fieldset className="text-sm md:col-span-2">
                  <legend className="font-medium">Matches these work types</legend>
                  <div className="flex flex-wrap gap-3">
                    {WORK_TYPES.map(([k, label]) => (
                      <label key={k} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          name="work_types"
                          value={k}
                          defaultChecked={t.work_types.includes(k)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {!fix ? (
                <label className="text-sm">
                  Saving share (% of the steps’ cost)
                  <input
                    name="saving_share"
                    type="number"
                    min={1}
                    max={100}
                    defaultValue={t.saving_share ?? ''}
                    className={inputCls}
                  />
                </label>
              ) : null}
              <label className="text-sm">
                Base {credit}
                <input
                  name="base_ingots"
                  step="0.5"
                  type="number"
                  defaultValue={t.base_ingots}
                  className={inputCls}
                />
              </label>
              <label className="text-sm">
                {credit} per extra step
                <input
                  name="per_step_ingots"
                  step="0.5"
                  type="number"
                  defaultValue={t.per_step_ingots}
                  className={inputCls}
                />
              </label>
              <label className="text-sm">
                {credit} per extra system
                <input
                  name="per_system_ingots"
                  step="0.5"
                  type="number"
                  defaultValue={t.per_system_ingots}
                  className={inputCls}
                />
              </label>
              <label className="text-sm">
                Lowest automation score (out of 20)
                <input
                  name="min_score"
                  type="number"
                  min={0}
                  max={20}
                  defaultValue={t.min_score}
                  className={inputCls}
                />
              </label>
              <label className="text-sm">
                Needs at least this many different systems
                <input
                  name="min_systems"
                  type="number"
                  min={0}
                  max={10}
                  defaultValue={t.min_systems}
                  className={inputCls}
                />
              </label>
              <label className="flex items-center gap-1 text-sm">
                <input name="ai" type="checkbox" defaultChecked={t.ai} /> Uses AI
              </label>
              {!fix ? (
                <label className="flex items-center gap-1 text-sm">
                  <input name="active" type="checkbox" defaultChecked={t.active} /> On
                </label>
              ) : null}
              <div className="md:col-span-2">
                <button className={btnCls}>Save {t.name}</button>
              </div>
            </form>
          </Panel>
        );
      })}
    </>
  );
}
