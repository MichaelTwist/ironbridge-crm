'use client';
import { useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import {
  KIND_LABEL,
  STEP_KINDS,
  VALUE_LABEL,
  VALUES,
  WASTES,
  WORK_TYPES,
  type Lane,
  type Step,
} from '@/lib/maps';
import { inputCls } from './kit';

type LaneRow = { id: string | null; name: string; kind: 'role' | 'system'; hourly_cost: string };
type BranchRow = { label: string; share: string; to: string };
type StepRow = {
  key: string;
  id: string | null;
  lane: number;
  kind: Step['kind'];
  name: string;
  touch: string;
  wait: string;
  per: string;
  value: Step['value'];
  share: string;
  wastes: string[];
  systems: string;
  personal: boolean;
  pain: string;
  rate: string;
  auto: [string, string, string, string];
  measured: boolean;
  work: string;
  quote: string;
  branches: BranchRow[];
  open: boolean;
  keep: boolean;
};

let seq = 0;
const newKey = () => `r${++seq}`;
const num = (v: string) => (v.trim() === '' ? null : Number(v));
/** Draft rows carry made-up ids until saved; only real ids go back to the database. */
const realId = (id: string) => (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id) ? id : null);

/** Turns saved rows into editor rows (branches point at row keys, not ids, while editing). */
export function toRows(lanes: Lane[], steps: Step[]) {
  // Keys from the order, so the server and the browser agree (new rows get their own later).
  const keys = new Map(steps.map((s, i) => [s.id, `s${i}`]));
  const laneRows: LaneRow[] = lanes.map((l) => ({
    id: realId(l.id),
    name: l.name,
    kind: l.kind,
    hourly_cost: String(l.hourly_cost),
  }));
  const rows: StepRow[] = steps.map((s) => ({
    key: keys.get(s.id)!,
    id: realId(s.id),
    lane: Math.max(
      0,
      lanes.findIndex((l) => l.id === s.lane_id),
    ),
    kind: s.kind,
    name: s.name,
    touch: String(s.touch_minutes),
    wait: String(s.wait_minutes),
    per: String(s.per_month),
    value: s.value,
    share: s.waste_share == null ? '' : String(s.waste_share),
    wastes: s.wastes,
    systems: s.systems.join(', '),
    personal: s.personal_data,
    pain: s.pain ?? '',
    rate: s.hourly_cost == null ? '' : String(s.hourly_cost),
    auto: [s.auto_repetitive, s.auto_rules, s.auto_digital, s.auto_volume].map((v) =>
      v == null ? '' : String(v),
    ) as StepRow['auto'],
    measured: s.measured,
    work: s.work_type ?? '',
    quote: s.source_quote ?? '',
    branches: s.branches.map((b) => ({
      label: b.label,
      share: String(b.share),
      to: keys.get(b.to) ?? '',
    })),
    open: false,
    keep: true,
  }));
  return { laneRows, rows };
}

/**
 * The Steps tab (REQ-111): a spreadsheet-style list, keyboard first. Enter on a step's name adds a
 * row below; Ctrl or ⌘ with an arrow moves a row. Everything is saved in one go by the form it sits in.
 */
export function MapEditor({
  lanes,
  steps,
  readOnly = false,
  name = 'payload',
  tickable = false,
}: {
  lanes: Lane[];
  steps: Step[];
  readOnly?: boolean;
  name?: string;
  /** Reviewing a Rivet draft: each step has a Keep tick; unticked steps are left out (REQ-118). */
  tickable?: boolean;
}) {
  const init = toRows(lanes, steps);
  const [laneRows, setLanes] = useState<LaneRow[]>(
    init.laneRows.length ? init.laneRows : [{ id: null, name: '', kind: 'role', hourly_cost: '0' }],
  );
  const [rows, setRows] = useState<StepRow[]>(init.rows);
  const table = useRef<HTMLTableSectionElement>(null);

  const blank = (lane = 0): StepRow => ({
    key: newKey(),
    id: null,
    lane,
    kind: 'task',
    name: '',
    touch: '0',
    wait: '0',
    per: rows[rows.length - 1]?.per ?? '0',
    value: 'needed',
    share: '',
    wastes: [],
    systems: '',
    personal: false,
    pain: '',
    rate: '',
    auto: ['', '', '', ''],
    measured: false,
    work: '',
    quote: '',
    branches: [],
    open: false,
    keep: true,
  });
  const set = (i: number, patch: Partial<StepRow>) =>
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const move = (i: number, by: number) =>
    setRows((rs) => {
      const j = i + by;
      if (j < 0 || j >= rs.length) return rs;
      const c = [...rs];
      [c[i], c[j]] = [c[j]!, c[i]!];
      return c;
    });
  const focusCell = (i: number, col = 'name') =>
    setTimeout(
      () =>
        table.current
          ?.querySelector<HTMLInputElement>(`[data-row="${i}"][data-col="${col}"]`)
          ?.focus(),
      0,
    );
  const addAfter = (i: number, col = 'name') => {
    setRows((rs) => [...rs.slice(0, i + 1), blank(rs[i]?.lane ?? 0), ...rs.slice(i + 1)]);
    focusCell(i + 1, col);
  };
  // The cell's value when it was entered, so Escape can put it back.
  const before = useRef<{ row: string; col: string; value: string } | null>(null);
  const remember = (e: FocusEvent<HTMLElement>) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.row && t.dataset.col)
      before.current = { row: t.dataset.row, col: t.dataset.col, value: t.value };
  };
  const field = { name: 'name', touch: 'touch', wait: 'wait', per: 'per', share: 'share' } as const;
  // Like a spreadsheet: Enter goes to the same cell on the next row (a new row from the last one);
  // Escape cancels the edit of the cell; Ctrl or ⌘ with an arrow moves the row.
  const keys = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    const col = e.currentTarget.dataset.col ?? 'name';
    if (e.key === 'Escape') {
      const b = before.current;
      const f = field[col as keyof typeof field];
      if (b && b.row === String(i) && b.col === col && f) {
        e.preventDefault();
        set(i, { [f]: b.value });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (i === rows.length - 1) addAfter(i, col);
      else focusCell(i + 1, col);
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      move(i, e.key === 'ArrowUp' ? -1 : 1);
      focusCell(i + (e.key === 'ArrowUp' ? -1 : 1), col);
    }
  };

  const kept = rows.filter((r) => r.keep && r.name.trim());
  // Hours a month as typed, with rework loops, the same way the saved figures work (T25).
  const stepHours = kept.map((r) =>
    r.kind === 'start' || r.kind === 'end'
      ? 0
      : ((Number(r.touch) || 0) * (Number(r.per) || 0)) / 60,
  );
  const liveHours =
    stepHours.reduce((t, h) => t + h, 0) +
    kept.reduce((t, r, i) => {
      if (r.kind !== 'decision') return t;
      return (
        t +
        r.branches.reduce((u, b) => {
          const to = kept.findIndex((x) => x.key === b.to);
          if (to < 0 || to >= i) return u;
          const loop = stepHours.slice(to, i + 1).reduce((v, h) => v + h, 0);
          return u + ((Number(b.share) || 0) / 100) * loop;
        }, 0)
      );
    }, 0);
  const index = new Map(kept.map((r, i) => [r.key, i]));
  const payload = JSON.stringify({
    lanes: laneRows.map((l) => ({
      id: l.id,
      name: l.name,
      kind: l.kind,
      hourly_cost: Number(l.hourly_cost) || 0,
    })),
    steps: kept.map((r) => ({
      id: r.id,
      lane: r.lane,
      kind: r.kind,
      name: r.name,
      touch_minutes: r.kind === 'start' || r.kind === 'end' ? 0 : Number(r.touch) || 0,
      wait_minutes: r.kind === 'start' || r.kind === 'end' ? 0 : Number(r.wait) || 0,
      per_month: Number(r.per) || 0,
      value: r.value,
      waste_share: r.value === 'needed' ? num(r.share) : null,
      wastes: r.wastes,
      systems: r.systems
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      personal_data: r.personal,
      pain: r.pain.trim() || null,
      hourly_cost: num(r.rate),
      auto_repetitive: num(r.auto[0]),
      auto_rules: num(r.auto[1]),
      auto_digital: num(r.auto[2]),
      auto_volume: num(r.auto[3]),
      measured: r.measured,
      work_type: r.work || null,
      source_quote: r.quote || null,
      branches:
        r.kind === 'decision'
          ? r.branches
              .filter((b) => b.label.trim() || b.to)
              .map((b) => ({
                label: b.label,
                share: Number(b.share) || 0,
                to: index.get(b.to) ?? -1,
              }))
          : [],
    })),
  });

  return (
    <div className="mb-4">
      <input type="hidden" name={name} value={payload} />
      <fieldset disabled={readOnly} className="mb-4">
        <legend className="mb-1 text-sm font-semibold">Lanes (a role or a system)</legend>
        <table className="w-full max-w-2xl text-sm" aria-label="Lanes">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="p-1">Lane</th>
              <th className="w-32 p-1">Kind</th>
              <th className="w-32 p-1">Cost an hour (£)</th>
              <th className="w-10 p-1">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {laneRows.map((l, i) => (
              <tr key={i} className="border-t border-line">
                <td className="p-1">
                  <input
                    aria-label={`Lane ${i + 1} name`}
                    value={l.name}
                    placeholder="e.g. Office manager"
                    onChange={(e) =>
                      setLanes((ls) =>
                        ls.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)),
                      )
                    }
                    className={inputCls}
                  />
                </td>
                <td className="p-1">
                  <select
                    aria-label={`Lane ${i + 1} kind`}
                    value={l.kind}
                    onChange={(e) =>
                      setLanes((ls) =>
                        ls.map((x, k) =>
                          k === i ? { ...x, kind: e.target.value as LaneRow['kind'] } : x,
                        ),
                      )
                    }
                    className={inputCls}
                  >
                    <option value="role">Role</option>
                    <option value="system">System</option>
                  </select>
                </td>
                <td className="p-1">
                  <input
                    aria-label={`Lane ${i + 1} cost an hour`}
                    inputMode="decimal"
                    value={l.hourly_cost}
                    onChange={(e) =>
                      setLanes((ls) =>
                        ls.map((x, k) => (k === i ? { ...x, hourly_cost: e.target.value } : x)),
                      )
                    }
                    className={inputCls}
                  />
                </td>
                <td className="p-1">
                  <button
                    type="button"
                    aria-label={`Remove lane ${i + 1}`}
                    className="px-1 text-iron"
                    onClick={() => {
                      if (laneRows.length < 2) return;
                      setLanes((ls) => ls.filter((_, k) => k !== i));
                      setRows((rs) =>
                        rs.map((r) => ({
                          ...r,
                          lane: r.lane === i ? 0 : r.lane > i ? r.lane - 1 : r.lane,
                        })),
                      );
                    }}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {readOnly ? null : (
          <button
            type="button"
            className="mt-1 rounded border border-line px-2 py-1 text-sm"
            onClick={() =>
              setLanes((ls) => [...ls, { id: null, name: '', kind: 'role', hourly_cost: '0' }])
            }
          >
            + Add lane
          </button>
        )}
      </fieldset>

      <fieldset disabled={readOnly}>
        <legend className="mb-1 text-sm font-semibold">
          Steps{' '}
          <span className="font-normal text-muted">
            (Enter moves down a row, adding one at the end; Escape cancels a cell’s edit; Ctrl or ⌘
            with ↑ ↓ moves a step)
          </span>
        </legend>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[78rem] text-sm" aria-label="Steps">
            <thead>
              <tr className="text-left text-xs text-muted">
                {tickable ? <th className="w-12 p-1">Keep</th> : null}
                <th className="w-8 p-1">#</th>
                <th className="w-36 p-1">Lane</th>
                <th className="w-28 p-1">Kind</th>
                <th className="min-w-[18rem] p-1">Step</th>
                <th className="w-20 p-1">Touch (min)</th>
                <th className="w-20 p-1">Wait (min)</th>
                <th className="w-20 p-1">Times a month</th>
                <th className="w-28 p-1">Value</th>
                <th className="w-20 p-1">Waste share %</th>
                <th className="w-20 p-1 text-right">Hours a month</th>
                <th className="w-32 p-1">
                  <span className="sr-only">More, move or remove</span>
                </th>
              </tr>
            </thead>
            <tbody ref={table} onFocusCapture={remember}>
              {rows.map((r, i) => (
                <StepRows
                  key={r.key}
                  r={r}
                  i={i}
                  rows={rows}
                  laneRows={laneRows}
                  set={set}
                  move={move}
                  remove={() => setRows((rs) => rs.filter((_, k) => k !== i))}
                  onKey={keys(i)}
                  tickable={tickable}
                />
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm" aria-live="polite">
          Hours a month as typed (with rework):{' '}
          <strong data-testid="live-hours">{(Math.round(liveHours * 100) / 100).toFixed(2)}</strong>
        </p>
        {readOnly ? null : (
          <button
            type="button"
            onClick={() => addAfter(rows.length - 1)}
            className="mt-2 rounded border border-line px-2 py-1 text-sm"
          >
            + Add step
          </button>
        )}
      </fieldset>
    </div>
  );
}

function StepRows({
  r,
  i,
  rows,
  laneRows,
  set,
  move,
  remove,
  onKey,
  tickable,
}: {
  tickable: boolean;
  r: StepRow;
  i: number;
  rows: StepRow[];
  laneRows: LaneRow[];
  set: (i: number, p: Partial<StepRow>) => void;
  move: (i: number, by: number) => void;
  remove: () => void;
  onKey: (e: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const n = i + 1;
  const ends = r.kind === 'start' || r.kind === 'end';
  const hours = Math.round(((Number(r.touch) || 0) * (Number(r.per) || 0) * 100) / 60) / 100;
  const shareTotal = r.branches.reduce((t, b) => t + (Number(b.share) || 0), 0);
  return (
    <>
      <tr
        id={r.id ? `step-${r.id}` : undefined}
        className={`border-t border-line align-top ${r.keep ? '' : 'opacity-50'}`}
      >
        {tickable ? (
          <td className="p-1 pt-2 text-center">
            <input
              type="checkbox"
              aria-label={`Keep step ${n}`}
              checked={r.keep}
              onChange={(e) => set(i, { keep: e.target.checked })}
            />
          </td>
        ) : null}
        <td className="p-1 pt-2 text-muted">{n}</td>
        <td className="p-1">
          <select
            aria-label={`Step ${n} lane`}
            value={r.lane}
            onChange={(e) => set(i, { lane: Number(e.target.value) })}
            className={inputCls}
          >
            {laneRows.map((l, k) => (
              <option key={k} value={k}>
                {l.name || `Lane ${k + 1}`}
              </option>
            ))}
          </select>
        </td>
        <td className="p-1">
          <select
            aria-label={`Step ${n} kind`}
            value={r.kind}
            onChange={(e) => {
              const kind = e.target.value as StepRow['kind'];
              const next = rows[i + 1]?.key ?? '';
              set(i, {
                kind,
                branches:
                  kind === 'decision' && r.branches.length === 0
                    ? [
                        { label: 'Yes', share: '80', to: next },
                        { label: 'No', share: '20', to: '' },
                      ]
                    : r.branches,
                open: kind === 'decision' ? true : r.open,
              });
            }}
            className={inputCls}
          >
            {STEP_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </td>
        <td className="p-1">
          <input
            aria-label={`Step ${n} name`}
            data-row={i}
            data-col="name"
            value={r.name}
            onChange={(e) => set(i, { name: e.target.value })}
            onKeyDown={onKey}
            className={inputCls}
          />
        </td>
        <td className="p-1">
          <input
            aria-label={`Step ${n} touch minutes`}
            data-row={i}
            data-col="touch"
            onKeyDown={onKey}
            inputMode="numeric"
            value={ends ? '0' : r.touch}
            disabled={ends}
            onChange={(e) => set(i, { touch: e.target.value })}
            className={inputCls}
          />
        </td>
        <td className="p-1">
          <input
            aria-label={`Step ${n} wait minutes`}
            data-row={i}
            data-col="wait"
            onKeyDown={onKey}
            inputMode="numeric"
            value={ends ? '0' : r.wait}
            disabled={ends}
            onChange={(e) => set(i, { wait: e.target.value })}
            className={inputCls}
          />
        </td>
        <td className="p-1">
          <input
            aria-label={`Step ${n} times a month`}
            data-row={i}
            data-col="per"
            onKeyDown={onKey}
            inputMode="numeric"
            value={r.per}
            onChange={(e) => set(i, { per: e.target.value })}
            className={inputCls}
          />
        </td>
        <td className="p-1">
          <select
            aria-label={`Step ${n} value`}
            value={r.value}
            onChange={(e) => set(i, { value: e.target.value as StepRow['value'] })}
            className={inputCls}
          >
            {VALUES.map((v) => (
              <option key={v} value={v}>
                {VALUE_LABEL[v]}
              </option>
            ))}
          </select>
        </td>
        <td className="p-1">
          <input
            aria-label={`Step ${n} waste share`}
            data-row={i}
            data-col="share"
            onKeyDown={onKey}
            inputMode="numeric"
            value={r.value === 'needed' ? r.share : ''}
            disabled={r.value !== 'needed'}
            placeholder={r.value === 'needed' ? '0' : '–'}
            onChange={(e) => set(i, { share: e.target.value })}
            className={inputCls}
          />
        </td>
        <td className="p-1 pt-2 text-right tabular-nums">{hours}</td>
        <td className="p-1 pt-1 whitespace-nowrap">
          <button
            type="button"
            aria-expanded={r.open}
            aria-label={`More about step ${n}`}
            onClick={() => set(i, { open: !r.open })}
            className="px-1 text-network"
          >
            {r.open ? 'Less' : 'More'}
          </button>
          <button
            type="button"
            aria-label={`Move step ${n} up`}
            onClick={() => move(i, -1)}
            className="px-1"
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Move step ${n} down`}
            onClick={() => move(i, 1)}
            className="px-1"
          >
            ↓
          </button>
          <button
            type="button"
            aria-label={`Remove step ${n}`}
            onClick={remove}
            className="px-1 text-iron"
          >
            ✕
          </button>
        </td>
      </tr>
      {r.open || r.kind === 'decision' || (tickable && r.quote) ? (
        <tr className="bg-shade/40">
          <td colSpan={tickable ? 2 : 1} />
          <td colSpan={10} className="p-2">
            {r.kind === 'decision' ? (
              <div className="mb-2">
                <div className="mb-1 text-xs font-semibold">
                  Branches (shares must add up to 100%: now {shareTotal}%)
                </div>
                {r.branches.map((b, k) => (
                  <div key={k} className="mb-1 grid grid-cols-[1fr_6rem_16rem_2rem] gap-2">
                    <input
                      aria-label={`Step ${n} branch ${k + 1} label`}
                      value={b.label}
                      onChange={(e) =>
                        set(i, {
                          branches: r.branches.map((x, j) =>
                            j === k ? { ...x, label: e.target.value } : x,
                          ),
                        })
                      }
                      className={inputCls}
                    />
                    <input
                      aria-label={`Step ${n} branch ${k + 1} share`}
                      inputMode="numeric"
                      value={b.share}
                      onChange={(e) =>
                        set(i, {
                          branches: r.branches.map((x, j) =>
                            j === k ? { ...x, share: e.target.value } : x,
                          ),
                        })
                      }
                      className={inputCls}
                    />
                    <select
                      aria-label={`Step ${n} branch ${k + 1} goes to`}
                      value={b.to}
                      onChange={(e) =>
                        set(i, {
                          branches: r.branches.map((x, j) =>
                            j === k ? { ...x, to: e.target.value } : x,
                          ),
                        })
                      }
                      className={inputCls}
                    >
                      <option value="">Goes to…</option>
                      {rows.map((o, j) =>
                        j === i ? null : (
                          <option key={o.key} value={o.key}>
                            {j + 1}. {o.name || '(unnamed)'}
                            {j < i ? ' (back: rework)' : ''}
                          </option>
                        ),
                      )}
                    </select>
                    <button
                      type="button"
                      aria-label={`Remove branch ${k + 1} of step ${n}`}
                      onClick={() => set(i, { branches: r.branches.filter((_, j) => j !== k) })}
                      className="text-iron"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="rounded border border-line px-2 py-0.5 text-xs"
                  onClick={() =>
                    set(i, { branches: [...r.branches, { label: '', share: '0', to: '' }] })
                  }
                >
                  + Add branch
                </button>
              </div>
            ) : null}
            {r.open ? (
              <div className="grid gap-2 md:grid-cols-3">
                <fieldset className="text-xs">
                  <legend className="font-semibold">Waste tags</legend>
                  <div className="grid grid-cols-2 gap-x-2">
                    {WASTES.map(([k, label]) => (
                      <label key={k} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={r.wastes.includes(k)}
                          onChange={(e) =>
                            set(i, {
                              wastes: e.target.checked
                                ? [...r.wastes, k]
                                : r.wastes.filter((w) => w !== k),
                            })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="space-y-1 text-xs">
                  <label className="block">
                    Work type
                    <select
                      value={r.work}
                      onChange={(e) => set(i, { work: e.target.value })}
                      className={inputCls}
                    >
                      <option value="">Not set</option>
                      {WORK_TYPES.map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    Systems (comma between)
                    <input
                      value={r.systems}
                      onChange={(e) => set(i, { systems: e.target.value })}
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    Pain note
                    <input
                      value={r.pain}
                      onChange={(e) => set(i, { pain: e.target.value })}
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    Cost an hour for this step only (£, blank = the lane’s)
                    <input
                      inputMode="decimal"
                      value={r.rate}
                      onChange={(e) => set(i, { rate: e.target.value })}
                      className={inputCls}
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={r.personal}
                      onChange={(e) => set(i, { personal: e.target.checked })}
                    />
                    Touches personal data
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={r.measured}
                      onChange={(e) => set(i, { measured: e.target.checked })}
                    />
                    Times are measured (not estimated)
                  </label>
                </div>
                <fieldset className="text-xs">
                  <legend className="font-semibold">
                    Automation (1 to 5 each, or leave all blank)
                  </legend>
                  {(['Repetitive', 'Rule-based', 'Digital input', 'Volume'] as const).map(
                    (label, k) => (
                      <label key={label} className="grid grid-cols-[7rem_4rem] items-center gap-1">
                        {label}
                        <input
                          aria-label={`Step ${n} automation: ${label}`}
                          inputMode="numeric"
                          value={r.auto[k]}
                          onChange={(e) => {
                            const auto = [...r.auto] as StepRow['auto'];
                            auto[k] = e.target.value;
                            set(i, { auto });
                          }}
                          className={inputCls}
                        />
                      </label>
                    ),
                  )}
                </fieldset>
              </div>
            ) : null}
            {r.quote ? (
              <blockquote className="mt-1 border-l-2 border-network pl-2 text-xs text-muted">
                From the transcript: “{r.quote}”
              </blockquote>
            ) : null}
          </td>
        </tr>
      ) : null}
    </>
  );
}
