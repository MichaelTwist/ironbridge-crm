import { Swimlane } from './MapDrawings';
import { Badge, btn2Cls, btnCls, inputCls } from './kit';
import { MAP_KIND_LABEL, minutesLabel, readFigures, type Lane, type Step } from '@/lib/maps';
import { formatPenceWhole } from '@/components/maps/kit';
import { longDate, ukDateTime } from '@/components/maps/kit';

export type PortalMap = {
  id: string;
  process: string;
  title: string;
  kind: 'as_is' | 'to_be';
  published_on: string;
  figures: unknown;
  lanes: { id: string; name: string; kind: 'role' | 'system' }[];
  steps: {
    id: string;
    lane_id: string;
    kind: Step['kind'];
    name: string;
    touch_minutes: number;
    wait_minutes: number;
    per_month: number;
    value: Step['value'];
    measured: boolean;
    branches: { label: string; share: number; to: string }[];
  }[];
  comments: { step_id: string | null; body: string; by: string; at: string }[];
  signoffs: { by: string; at: string }[];
};

/**
 * Published maps in the client portal (REQ-121 to REQ-123, REQ-117): read-only drawings, figures
 * labelled estimated or measured, a comment on any step, and the "as is" sign-off.
 */
export function PortalMaps({
  maps,
  comment,
  signOff,
}: {
  maps: PortalMap[];
  comment: (mapId: string) => (form: FormData) => Promise<void>;
  signOff: (mapId: string) => () => Promise<void>;
}) {
  if (!maps.length) return null;
  return (
    <section id="maps" className="mt-8">
      <h2 className="mb-1 font-display text-xl font-semibold">Your processes</h2>
      <p className="mb-4 text-sm text-muted">
        Living process maps: how each process works, what it costs, and what changes are saving.
      </p>
      {maps.map((m) => {
        const f = readFigures(m.figures);
        const lanes: Lane[] = m.lanes.map((l) => ({ ...l, hourly_cost: 0 }));
        const steps: Step[] = m.steps.map((s, i) => ({
          ...s,
          sort: i,
          waste_share: null,
          wastes: [],
          systems: [],
          personal_data: false,
          pain: null,
          hourly_cost: null,
          auto_repetitive: null,
          auto_rules: null,
          auto_digital: null,
          auto_volume: null,
          source_quote: null,
          copied_from_step: null,
        }));
        const measured = m.steps.filter((s) => s.measured).length;
        const basis =
          measured === 0
            ? 'All figures are estimates.'
            : measured === m.steps.filter((s) => s.kind !== 'start' && s.kind !== 'end').length
              ? 'All figures use measured times.'
              : `${measured} step${measured === 1 ? ' uses' : 's use'} measured times; the rest are estimates.`;
        return (
          <article
            key={m.id}
            className="mb-6 rounded-[var(--radius-panel)] border border-line bg-surface p-4"
          >
            <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-lg font-semibold">
                {m.title} <Badge tone="info">{MAP_KIND_LABEL[m.kind]}</Badge>
              </h3>
              <span className="text-xs text-muted">Published {longDate(m.published_on)}</span>
            </header>
            <dl className="mb-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-5">
              {[
                [
                  'Hours a month',
                  f.hours_per_month.toLocaleString('en-GB', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  }),
                ],
                ['Cost per year', formatPenceWhole(f.cost_per_year_pence)],
                ['Waste per year', formatPenceWhole(f.waste_per_year_pence)],
                ['Lead time', minutesLabel(f.lead_time_minutes)],
                ['Handoffs', String(f.handoffs)],
              ].map(([k, v]) => (
                <div key={k} className="rounded border border-line p-2">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mb-2 text-sm">
              <Badge tone={measured ? 'good' : 'plain'}>
                {measured ? 'Measured' : 'Estimated'}
              </Badge>{' '}
              {basis}
            </p>
            <Swimlane title={m.title} lanes={lanes} steps={steps} showCost={false} />
            <ol className="mt-3 list-decimal pl-5 text-sm">
              {m.steps.map((s) => (
                <li key={s.id}>
                  {s.name}{' '}
                  <span className="text-muted">
                    (
                    {s.kind === 'wait'
                      ? `wait ${minutesLabel(s.wait_minutes)}`
                      : `${minutesLabel(s.touch_minutes)}`}
                    , {s.measured ? 'measured' : 'estimated'})
                  </span>
                  {m.comments
                    .filter((c) => c.step_id === s.id)
                    .map((c, i) => (
                      <blockquote key={i} className="ml-2 border-l-2 border-network pl-2 text-xs">
                        “{c.body}”{' '}
                        <span className="text-muted">
                          {c.by}, {ukDateTime(c.at)}
                        </span>
                      </blockquote>
                    ))}
                </li>
              ))}
            </ol>
            {m.comments
              .filter((c) => !c.step_id)
              .map((c, i) => (
                <blockquote key={i} className="mt-2 border-l-2 border-network pl-2 text-xs">
                  “{c.body}”{' '}
                  <span className="text-muted">
                    {c.by}, {ukDateTime(c.at)}
                  </span>
                </blockquote>
              ))}
            <form action={comment(m.id)} className="mt-3 grid gap-2 md:grid-cols-[14rem_1fr_auto]">
              <label className="text-xs">
                About
                <select name="step_id" className={inputCls} aria-label={`Comment on: ${m.title}`}>
                  <option value="">The whole map</option>
                  {m.steps.map((s, i) => (
                    <option key={s.id} value={s.id}>
                      {i + 1}. {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs">
                Your comment
                <input name="body" required maxLength={2000} className={inputCls} />
              </label>
              <button className={`${btn2Cls} self-end`}>Add comment</button>
            </form>
            {m.kind === 'as_is' ? (
              m.signoffs.length ? (
                <p className="mt-3 text-sm text-ok">
                  ✓ Signed off as “This is how it works today” by {m.signoffs[0]!.by} on{' '}
                  {ukDateTime(m.signoffs[0]!.at)}.
                </p>
              ) : (
                <form action={signOff(m.id)} className="mt-3">
                  <button className={btnCls}>This is how it works today</button>
                  <p className="mt-1 text-xs text-muted">
                    Signing off tells us the map is right. It can’t be undone; add a comment if
                    anything changes.
                  </p>
                </form>
              )
            ) : null}
          </article>
        );
      })}
    </section>
  );
}
