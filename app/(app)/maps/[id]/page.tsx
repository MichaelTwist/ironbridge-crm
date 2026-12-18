import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MapEditor } from '@/components/maps/MapEditor';
import { Swimlane, ValueStream } from '@/components/maps/MapDrawings';
import {
  Badge,
  Notice,
  PageHeader,
  Panel,
  Table,
  Tabs,
  Tile,
  Tiles,
  btn2Cls,
  btnCls,
  linkCls,
} from '@/components/maps/kit';
import { canWrite, needRead, db } from '@/lib/maps-server';
import { loadMap, type LoadedMap } from '@/lib/data/maps';
import { loadCatalogue, loadRecSettings } from '@/lib/data/recommendations';
import { recommendationsForMap } from '@/lib/recommendations';
import {
  KIND_LABEL,
  MAP_KIND_LABEL,
  MAP_STATUS_LABEL,
  VALUE_LABEL,
  WASTE_LABEL,
  compareMaps,
  minutesLabel,
  type Waste,
} from '@/lib/maps';
import { formatPence, formatPenceWhole } from '@/components/maps/kit';
import { ukDate, ukDateTime } from '@/components/maps/kit';
import { addOpportunity, copyToBe, moveStep, saveSteps, setMapStatus } from '../actions';

const hours = (h: number) =>
  `${h.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h`;

/** A process map (REQ-105 to REQ-117): steps, drawings, compare and comments. */
export default async function MapPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const a = await needRead('delivery');
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab ?? 'steps';
  const supabase = await db();
  const m = await loadMap(supabase, id);
  if (!m) notFound();
  const w = canWrite(a, 'delivery');
  const f = m.figures;
  // Steps that are part of a recommendation (REQ-146).
  const [catalogue, recSettings] = await Promise.all([
    loadCatalogue(supabase),
    loadRecSettings(supabase, m.process.organisation_id),
  ]);
  const marks = new Map<string, string>();
  for (const r of recommendationsForMap(m, catalogue, recSettings))
    for (const sid of r.stepIds) marks.set(sid, r.buildName);
  const [siblings, comments, signoffs, opps] = await Promise.all([
    supabase
      .from('process_map')
      .select('id, title, kind, status, copied_from')
      .eq('process_id', m.process.id)
      .order('created_at'),
    supabase
      .from('map_comment')
      .select('id, step_id, body, by_email, created_at')
      .eq('map_id', id)
      .order('created_at'),
    supabase
      .from('map_signoff')
      .select('id, by_email, created_at')
      .eq('map_id', id)
      .order('created_at'),
    supabase
      .from('ai_opportunity')
      .select('id, map_step_id')
      .in(
        'map_step_id',
        m.steps.map((s) => s.id),
      ),
  ]);
  const others = (siblings.data ?? []) as {
    id: string;
    title: string;
    kind: string;
    status: string;
    copied_from: string | null;
  }[];
  const linked = new Set(
    ((opps.data ?? []) as { map_step_id: string }[]).map((o) => o.map_step_id),
  );
  const tabs = [
    ['steps', 'Steps'],
    ['swimlane', 'Swimlane'],
    ['value', 'Value stream'],
    ['compare', 'Compare'],
    [
      'comments',
      `Client comments (${(comments.data ?? []).length + (signoffs.data ?? []).length})`,
    ],
  ].map(([key, label]) => ({ key: key!, label: label!, href: `/maps/${id}?tab=${key}` }));
  const registerHref = `/organisations/${m.process.organisation_id}/registers`;

  return (
    <>
      <PageHeader
        title={m.map.title}
        sub={
          <>
            <Link className={linkCls} href={`/organisations/${m.process.organisation_id}`}>
              {m.process.company}
            </Link>{' '}
            ·{' '}
            <Link className={linkCls} href={registerHref}>
              {m.process.name}
            </Link>{' '}
            · <Badge tone="info">{MAP_KIND_LABEL[m.map.kind]}</Badge>{' '}
            <Badge
              tone={
                m.map.status === 'published'
                  ? 'good'
                  : m.map.status === 'checked'
                    ? 'info'
                    : 'plain'
              }
            >
              {MAP_STATUS_LABEL[m.map.status]}
              {m.map.published_on ? ` ${ukDate(m.map.published_on)}` : ''}
            </Badge>
          </>
        }
        actions={
          <>
            {w && m.map.status === 'draft' ? (
              <form action={setMapStatus.bind(null, id, 'checked')}>
                <button className={btn2Cls}>Mark as checked</button>
              </form>
            ) : null}
            {w && m.map.status !== 'published' ? (
              <form action={setMapStatus.bind(null, id, 'published')}>
                <button className={btnCls}>Publish</button>
              </form>
            ) : null}
            {w && m.map.status !== 'draft' ? (
              <form action={setMapStatus.bind(null, id, 'draft')}>
                <button className={btn2Cls}>Back to draft</button>
              </form>
            ) : null}
            {w && m.map.kind === 'as_is' ? (
              <form action={copyToBe.bind(null, id)}>
                <button className={btn2Cls}>Make a “to be” copy</button>
              </form>
            ) : null}
            <Link className={btn2Cls} href={`/maps/${id}/print`}>
              PDF or image
            </Link>
            <a className={btn2Cls} href={`/maps/${id}/bpmn`} download>
              BPMN file
            </a>
          </>
        }
      />
      {sp.error ? <Notice tone="bad">{sp.error}</Notice> : null}
      {others.length > 1 ? (
        <p className="mb-3 text-sm">
          Maps of this process:{' '}
          {others.map((o, i) => (
            <span key={o.id}>
              {i ? ' · ' : ''}
              {o.id === id ? (
                <strong>{o.title}</strong>
              ) : (
                <Link className={linkCls} href={`/maps/${o.id}?tab=${tab}`}>
                  {o.title}
                </Link>
              )}{' '}
              <span className="text-muted">({MAP_STATUS_LABEL[o.status as 'draft']})</span>
            </span>
          ))}
        </p>
      ) : null}
      <Tiles>
        <Tile
          label="Hours a month"
          value={hours(f.hours_per_month)}
          note={
            f.rework_hours_per_month ? `${hours(f.rework_hours_per_month)} of it rework` : undefined
          }
        />
        <Tile label="Cost per year" value={formatPenceWhole(f.cost_per_year_pence)} />
        <Tile
          label="Waste per year"
          value={formatPenceWhole(f.waste_per_year_pence)}
          note={`${f.waste_percent}% of the cost`}
        />
        <Tile
          label="Lead time"
          value={minutesLabel(f.lead_time_minutes)}
          note={`${f.lead_time_minutes.toLocaleString('en-GB')} minutes · cycle efficiency ${f.cycle_efficiency_percent}% · ${f.handoffs} handoff${f.handoffs === 1 ? '' : 's'}`}
        />
      </Tiles>
      <Tabs tabs={tabs} current={tab} />
      {tab === 'steps' ? (
        <StepsTab m={m} write={w} linked={linked} added={sp.added} marks={marks} />
      ) : null}
      {tab === 'swimlane' ? (
        <SwimlaneTab m={m} write={w} selected={sp.step ?? null} marks={marks} />
      ) : null}
      {tab === 'value' ? (
        <Panel title="Value stream">
          <ValueStream
            steps={m.steps}
            totals={{
              lead: f.lead_time_minutes,
              touch: f.touch_minutes,
              wait: f.wait_minutes,
              efficiency: f.cycle_efficiency_percent,
              handoffs: f.handoffs,
            }}
          />
          <dl className="mt-3 grid max-w-xl grid-cols-[12rem_1fr] gap-y-1 text-sm">
            <dt className="text-muted">Working time</dt>
            <dd>
              {minutesLabel(f.touch_minutes)} ({f.touch_minutes.toLocaleString('en-GB')} minutes)
            </dd>
            <dt className="text-muted">Waiting time</dt>
            <dd>
              {minutesLabel(f.wait_minutes)} ({f.wait_minutes.toLocaleString('en-GB')} minutes)
            </dd>
            <dt className="text-muted">Lead time</dt>
            <dd>
              {minutesLabel(f.lead_time_minutes)} ({f.lead_time_minutes.toLocaleString('en-GB')}{' '}
              minutes)
            </dd>
            <dt className="text-muted">Cycle efficiency</dt>
            <dd>{f.cycle_efficiency_percent}%</dd>
            <dt className="text-muted">Handoffs</dt>
            <dd>{f.handoffs}</dd>
            <dt className="text-muted">Cost per year</dt>
            <dd>{formatPence(f.cost_per_year_pence)}</dd>
            <dt className="text-muted">Waste per year</dt>
            <dd>{formatPence(f.waste_per_year_pence)}</dd>
          </dl>
        </Panel>
      ) : null}
      {tab === 'compare' ? <CompareTab m={m} others={others} withId={sp.with} /> : null}
      {tab === 'comments' ? (
        <Panel title="What the client said">
          {(signoffs.data ?? []).map((g) => (
            <Notice key={g.id} tone="good">
              Signed off “This is how it works today” by {g.by_email} on {ukDateTime(g.created_at)}.
            </Notice>
          ))}
          <Table
            rows={
              (comments.data ?? []) as {
                id: string;
                step_id: string | null;
                body: string;
                by_email: string;
                created_at: string;
              }[]
            }
            rowKey={(r) => r.id}
            empty="No comments yet."
            columns={[
              { key: 'w', label: 'When', render: (r) => ukDateTime(r.created_at) },
              { key: 'b', label: 'Who', render: (r) => r.by_email },
              {
                key: 's',
                label: 'Step',
                render: (r) => m.steps.find((s) => s.id === r.step_id)?.name ?? 'Whole map',
              },
              { key: 'c', label: 'Comment', render: (r) => r.body },
            ]}
          />
          <p className="mt-2 text-xs text-muted">
            Client comments and sign-offs are permanent: nobody can change or delete them.
          </p>
        </Panel>
      ) : null}
    </>
  );
}

function StepsTab({
  m,
  write,
  linked,
  added,
  marks,
}: {
  m: LoadedMap;
  write: boolean;
  linked: Set<string>;
  added?: string;
  marks: Map<string, string>;
}) {
  const f = m.figures;
  const fig = new Map(f.steps.map((s) => [s.id, s]));
  return (
    <>
      {added ? (
        <Notice tone="good">
          Added to the AI opportunities register with its cost per year as the value.
        </Notice>
      ) : null}
      <Panel title="Steps">
        <form action={saveSteps.bind(null, m.map.id)}>
          {write ? (
            <label className="mb-3 block max-w-xl text-sm">
              Map title
              <input
                name="title"
                defaultValue={m.map.title}
                className="mt-1 w-full rounded border border-line bg-surface px-2 py-1"
              />
            </label>
          ) : null}
          <MapEditor
            key={JSON.stringify(m.steps.map((s) => s.id))}
            lanes={m.lanes}
            steps={m.steps}
            readOnly={!write}
          />
          {write ? <button className={btnCls}>Save steps</button> : null}
        </form>
      </Panel>
      <Panel
        title={`Figures and automation shortlist (on the list at ${f.shortlist_threshold} out of 20 or more)`}
      >
        <Table
          rows={m.steps}
          rowKey={(s) => s.id}
          columns={[
            { key: 'n', label: '#', render: (s) => s.sort + 1 },
            { key: 's', label: 'Step', render: (s) => s.name },
            { key: 'k', label: 'Kind', render: (s) => KIND_LABEL[s.kind] },
            { key: 'v', label: 'Value', render: (s) => VALUE_LABEL[s.value] },
            {
              key: 't',
              label: 'Waste tags',
              render: (s) => s.wastes.map((x) => WASTE_LABEL[x as Waste] ?? x).join(', '),
            },
            {
              key: 'h',
              label: 'Hours a month',
              align: 'right',
              render: (s) => fig.get(s.id)?.hours_per_month ?? 0,
            },
            {
              key: 'c',
              label: 'Cost per year',
              align: 'right',
              render: (s) => formatPence(fig.get(s.id)?.cost_per_year_pence ?? 0),
            },
            {
              key: 'm',
              label: 'Times',
              render: (s) =>
                s.measured ? <Badge tone="good">Measured</Badge> : <Badge>Estimated</Badge>,
            },
            {
              key: 'a',
              label: 'Automation',
              render: (s) => {
                const x = fig.get(s.id);
                if (x?.automation_score == null)
                  return <span className="text-muted">Not scored</span>;
                return (
                  <span className="whitespace-nowrap">
                    {x.automation_score}/20{' '}
                    {x.shortlisted ? <Badge tone="info">★ Shortlist</Badge> : null}
                  </span>
                );
              },
            },
            {
              key: 'r',
              label: 'What to build',
              render: (s) =>
                marks.has(s.id) ? (
                  <Link
                    href={`/organisations/${m.process.organisation_id}/build`}
                    className={linkCls}
                  >
                    <Badge tone="info">{marks.get(s.id)}</Badge>
                  </Link>
                ) : null,
            },
            {
              key: 'o',
              label: 'AI opportunity',
              render: (s) =>
                linked.has(s.id) ? (
                  <Badge tone="good">✓ In the register</Badge>
                ) : write && fig.get(s.id)?.automation_score != null ? (
                  <form action={addOpportunity.bind(null, m.map.id, s.id)}>
                    <button className="text-sm text-network underline">
                      Add to AI opportunities
                    </button>
                  </form>
                ) : null,
            },
          ]}
        />
        {f.rework_per_year_pence ? (
          <p className="mt-2 text-sm text-muted">
            Rework loops add {hours(f.rework_hours_per_month)} a month and{' '}
            {formatPence(f.rework_per_year_pence)} per year, all counted as waste.
          </p>
        ) : null}
      </Panel>
    </>
  );
}

function SwimlaneTab({
  m,
  write,
  selected,
  marks,
}: {
  m: LoadedMap;
  write: boolean;
  selected: string | null;
  marks: Map<string, string>;
}) {
  const s = m.steps.find((x) => x.id === selected);
  const fig = s ? m.figures.steps.find((x) => x.id === s.id) : undefined;
  const lane = s ? m.lanes.find((l) => l.id === s.lane_id) : undefined;
  return (
    <>
      <Panel title="Swimlane">
        <Swimlane
          title={m.map.title}
          lanes={m.lanes}
          steps={m.steps}
          selected={selected}
          stepHref={`/maps/${m.map.id}?tab=swimlane&step=`}
          onMove={write ? moveStep.bind(null, m.map.id) : undefined}
          marks={marks}
        />
        {marks.size ? (
          <p className="mt-2 text-xs text-muted">
            B = part of a build in What to build next; F = Fix first.{' '}
            <Link href={`/organisations/${m.process.organisation_id}/build`} className={linkCls}>
              See the list
            </Link>
          </p>
        ) : null}
      </Panel>
      {s ? (
        <Panel
          title={`Step ${s.sort + 1}: ${s.name}`}
          actions={
            <Link className={linkCls} href={`/maps/${m.map.id}?tab=steps#step-${s.id}`}>
              Edit in the step list
            </Link>
          }
        >
          <dl className="grid max-w-2xl grid-cols-[11rem_1fr] gap-y-1 text-sm">
            <dt className="text-muted">Lane</dt>
            <dd>{lane?.name}</dd>
            <dt className="text-muted">Kind</dt>
            <dd>{KIND_LABEL[s.kind]}</dd>
            <dt className="text-muted">Touch, wait</dt>
            <dd>
              {minutesLabel(s.touch_minutes)}, {minutesLabel(s.wait_minutes)} (
              {s.measured ? 'measured' : 'estimated'})
            </dd>
            <dt className="text-muted">Times a month</dt>
            <dd>{s.per_month}</dd>
            <dt className="text-muted">Value</dt>
            <dd>
              {VALUE_LABEL[s.value]}
              {s.value === 'needed' && s.waste_share ? ` (${s.waste_share}% waste)` : ''}
            </dd>
            <dt className="text-muted">Hours a month, cost per year</dt>
            <dd>
              {hours(fig?.hours_per_month ?? 0)}, {formatPence(fig?.cost_per_year_pence ?? 0)}
            </dd>
            <dt className="text-muted">Systems</dt>
            <dd>{s.systems.join(', ') || '–'}</dd>
            <dt className="text-muted">Personal data</dt>
            <dd>{s.personal_data ? 'Yes' : 'No'}</dd>
            {s.pain ? (
              <>
                <dt className="text-muted">Pain</dt>
                <dd>{s.pain}</dd>
              </>
            ) : null}
            {s.branches.length ? (
              <>
                <dt className="text-muted">Branches</dt>
                <dd>
                  {s.branches
                    .map(
                      (b) =>
                        `${b.label} ${b.share}% → ${m.steps.find((x) => x.id === b.to)?.name ?? '?'}`,
                    )
                    .join('; ')}
                </dd>
              </>
            ) : null}
            {s.source_quote ? (
              <>
                <dt className="text-muted">Where it came from</dt>
                <dd>“{s.source_quote}”</dd>
              </>
            ) : null}
          </dl>
          {write ? (
            <div className="mt-3 flex gap-2">
              <form action={moveStep.bind(null, m.map.id, s.id, -1)}>
                <button className={btn2Cls}>← Earlier in its lane</button>
              </form>
              <form action={moveStep.bind(null, m.map.id, s.id, 1)}>
                <button className={btn2Cls}>Later in its lane →</button>
              </form>
            </div>
          ) : null}
        </Panel>
      ) : (
        <p className="text-sm text-muted">Click a step to open it.</p>
      )}
    </>
  );
}

async function CompareTab({
  m,
  others,
  withId,
}: {
  m: LoadedMap;
  others: { id: string; title: string; kind: string; copied_from: string | null }[];
  withId?: string;
}) {
  const supabase = await db();
  // "As is" on the left, "to be" on the right.
  const asIsId = m.map.kind === 'to_be' ? m.map.copied_from : m.map.id;
  const toBeId =
    m.map.kind === 'to_be'
      ? m.map.id
      : (withId ?? others.find((o) => o.copied_from === m.map.id)?.id ?? null);
  if (!asIsId || !toBeId)
    return (
      <Panel title="Compare">
        <p className="text-sm text-muted">
          {m.map.kind === 'as_is'
            ? 'There is no “to be” copy yet. Use “Make a to be copy” to start one.'
            : 'This map was not copied from an “as is” map, so there is nothing to compare it with.'}
        </p>
      </Panel>
    );
  const [before, after] = await Promise.all([
    asIsId === m.map.id ? m : loadMap(supabase, asIsId),
    toBeId === m.map.id ? m : loadMap(supabase, toBeId),
  ]);
  if (!before || !after) return null;
  const c = compareMaps(before, after);
  const savingH =
    Math.round((before.figures.hours_per_month - after.figures.hours_per_month) * 100) / 100;
  const savingP = before.figures.cost_per_year_pence - after.figures.cost_per_year_pence;
  const choices = others.filter((o) => o.copied_from === asIsId);
  return (
    <>
      {choices.length > 1 ? (
        <p className="mb-2 text-sm">
          Compare with:{' '}
          {choices.map((o) => (
            <Link
              key={o.id}
              className={`${linkCls} mr-2`}
              href={`/maps/${asIsId}?tab=compare&with=${o.id}`}
            >
              {o.title}
            </Link>
          ))}
        </p>
      ) : null}
      <Tiles>
        <Tile label="Saving: hours a month" value={hours(savingH)} />
        <Tile
          label="Saving per year"
          value={formatPenceWhole(savingP)}
          note={formatPence(savingP)}
        />
        <Tile
          label="Lead time"
          value={`${minutesLabel(before.figures.lead_time_minutes)} → ${minutesLabel(after.figures.lead_time_minutes)}`}
        />
        <Tile
          label="Steps"
          value={`${c.removed.length} removed · ${c.added.length} added · ${c.changed.length} changed`}
        />
      </Tiles>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Removed">
          <ul className="list-disc pl-5 text-sm">
            {c.removed.map((s) => (
              <li key={s.id} className="line-through">
                {s.name}
              </li>
            ))}
            {!c.removed.length ? <li className="list-none text-muted">None</li> : null}
          </ul>
        </Panel>
        <Panel title="Added">
          <ul className="list-disc pl-5 text-sm">
            {c.added.map((s) => (
              <li key={s.id}>{s.name}</li>
            ))}
            {!c.added.length ? <li className="list-none text-muted">None</li> : null}
          </ul>
        </Panel>
        <Panel title="Changed">
          <ul className="list-disc pl-5 text-sm">
            {c.changed.map((x) => (
              <li key={x.after.id}>
                {x.before.name !== x.after.name
                  ? `${x.before.name} → ${x.after.name}`
                  : x.after.name}{' '}
                <span className="text-muted">
                  (touch {minutesLabel(x.before.touch_minutes)} →{' '}
                  {minutesLabel(x.after.touch_minutes)}, wait {minutesLabel(x.before.wait_minutes)}{' '}
                  → {minutesLabel(x.after.wait_minutes)}
                  {x.after.measured ? ', measured' : ''})
                </span>
              </li>
            ))}
            {!c.changed.length ? <li className="list-none text-muted">None</li> : null}
          </ul>
        </Panel>
      </div>
      <Panel title={`As is: ${before.map.title}`}>
        <Swimlane
          title={before.map.title}
          lanes={before.lanes}
          steps={before.steps}
          removed={new Set(c.removed.map((s) => s.id))}
          changed={new Set(c.changed.map((x) => x.before.id))}
        />
      </Panel>
      <Panel title={`To be: ${after.map.title}`}>
        <Swimlane
          title={after.map.title}
          lanes={after.lanes}
          steps={after.steps}
          changed={new Set([...c.changed.map((x) => x.after.id), ...c.added.map((s) => s.id)])}
        />
      </Panel>
    </>
  );
}
