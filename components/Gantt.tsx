import { GanttDrag } from '@/components/GanttDrag';
import { dayIndex, ganttScale, groupByStage } from '@/lib/gantt';
import { weightedPercent, type Schedule } from '@/lib/programme';
import { formatPlainDate } from '@/lib/time';

/**
 * A server-drawn SVG Gantt chart. Bars and milestones link to their task; critical work is iron
 * red, other work network blue, with the completed part filled. SVG attributes (not style="")
 * keep it inside the strict Content Security Policy. With framework stages, tasks sit under a
 * summary bar for their stage. With `drag`, bars can be dragged to move them or stretched by
 * their right-hand end (GanttDrag), and the programme re-plans.
 */
export function Gantt({
  tasks,
  links,
  schedule,
  today,
  nonWorking,
  hrefFor,
  stageOf,
  drag,
}: {
  tasks: { id: string; name: string; duration_days: number; percent_complete: number }[];
  links: { predecessor_id: string; successor_id: string }[];
  schedule: Schedule;
  today: string;
  nonWorking: string[];
  hrefFor: (taskId: string) => string;
  /** The framework stage a task belongs to, if any: tasks are grouped under a stage summary bar. */
  stageOf?: (taskId: string) => { id: string; name: string; position: number } | null;
  /** Lets writers drag bars: the engagement they belong to. */
  drag?: { engagementId: string };
}) {
  if (tasks.length === 0) return null;
  const display = stageOf
    ? groupByStage(tasks, stageOf)
    : tasks.map((task) => ({ kind: 'task' as const, task, staged: false }));
  const rows = display.flatMap((d) =>
    d.kind === 'task' ? [{ t: d.task, s: schedule.tasks.get(d.task.id)!, staged: d.staged }] : [],
  );
  const lineOf = new Map<string, number>();
  display.forEach((d, i) => d.kind === 'task' && lineOf.set(d.task.id, i));
  const summaries = display.flatMap((d, i) => {
    if (d.kind !== 'stage') return [];
    const sched = d.tasks.map((t) => schedule.tasks.get(t.id)!);
    return [
      {
        i,
        stage: d.stage,
        start: sched.reduce((m, x) => (x.start < m ? x.start : m), sched[0]!.start),
        finish: sched.reduce((m, x) => (x.finish > m ? x.finish : m), sched[0]!.finish),
        percent: weightedPercent(
          d.tasks.map((t) => ({ durationDays: t.duration_days, percent: t.percent_complete })),
        ),
      },
    ];
  });
  const first = rows.reduce((m, r) => (r.s.start < m ? r.s.start : m), rows[0]!.s.start);
  const last = rows.reduce((m, r) => (r.s.finish > m ? r.s.finish : m), schedule.finish ?? first);
  const sc = ganttScale(first, last);
  const LABEL = 230;
  const ROW = 30;
  const HEAD = 44;
  const width = LABEL + sc.days * sc.dayPx + 60;
  const height = HEAD + display.length * ROW + 8;
  const x = (date: string) => LABEL + dayIndex(sc.from, date) * sc.dayPx;
  const rowOf = new Map(rows.map((r, i) => [r.t.id, i]));
  const lineFor = (i: number) => lineOf.get(rows[i]!.t.id)!;
  const yMid = (i: number) => HEAD + i * ROW + ROW / 2;
  const off = new Set(nonWorking);
  const shade: number[] = [];
  if (sc.dayPx >= 8)
    for (let i = 0; i < sc.days; i++) {
      const d = new Date(Date.parse(`${sc.from}T00:00:00Z`) + i * 86_400_000);
      const iso = d.toISOString().slice(0, 10);
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6 || off.has(iso)) shade.push(i);
    }
  const todayIn = today >= sc.from && dayIndex(sc.from, today) < sc.days;

  return (
    <GanttDrag
      enabled={Boolean(drag)}
      engagementId={drag?.engagementId ?? ''}
      dayPx={sc.dayPx}
      nonWorking={nonWorking}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Programme chart from ${formatPlainDate(first)} to ${formatPlainDate(last)}`}
        className="block font-sans text-[12px]"
      >
        <defs>
          <marker
            id="arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto"
          >
            <path d="M0,0 L8,4 L0,8 z" className="fill-muted" />
          </marker>
        </defs>
        {/* Weekends and holidays */}
        {shade.map((i) => (
          <rect
            key={i}
            x={LABEL + i * sc.dayPx}
            y={HEAD}
            width={sc.dayPx}
            height={height - HEAD}
            className="fill-shade"
          />
        ))}
        {/* Row stripes and labels */}
        {display.map((_, i) => (
          <line
            key={`stripe${i}`}
            x1={0}
            x2={width}
            y1={HEAD + (i + 1) * ROW}
            y2={HEAD + (i + 1) * ROW}
            className="stroke-stripe"
          />
        ))}
        {summaries.map((g) => (
          <g key={g.stage.id}>
            <rect x={0} y={HEAD + g.i * ROW} width={LABEL} height={ROW} className="fill-paper" />
            <text x={10} y={yMid(g.i) + 4} fontWeight={700} className="fill-charcoal">
              {`${g.stage.position}. ${g.stage.name}`.slice(0, 30)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const indent = r.staged ? 26 : 10;
          const max = r.staged ? 28 : 30;
          return (
            <a key={r.t.id} href={hrefFor(r.t.id)}>
              <text x={indent} y={yMid(lineFor(i)) + 4} className="fill-network">
                {r.t.name.length > max ? `${r.t.name.slice(0, max - 1)}…` : r.t.name}
              </text>
            </a>
          );
        })}
        {/* Month and week scale */}
        <line x1={LABEL} x2={LABEL} y1={0} y2={height} className="stroke-line" />
        {sc.months.map((m) => (
          <text
            key={`m${m.x}`}
            x={LABEL + m.x + 4}
            y={16}
            className="fill-charcoal"
            fontWeight={600}
          >
            {m.label}
          </text>
        ))}
        {sc.weeks.map((w) => (
          <g key={`w${w.x}`}>
            <line x1={LABEL + w.x} x2={LABEL + w.x} y1={22} y2={height} className="stroke-line" />
            <text x={LABEL + w.x + 3} y={36} className="fill-muted" fontSize={11}>
              {w.label}
            </text>
          </g>
        ))}
        <line x1={0} x2={width} y1={HEAD} y2={HEAD} className="stroke-line" />
        {/* Links */}
        {links.map((l) => {
          const a = rowOf.get(l.predecessor_id);
          const b = rowOf.get(l.successor_id);
          if (a === undefined || b === undefined) return null;
          const ps = rows[a]!.s;
          const ss = rows[b]!.s;
          const x1 = x(ps.finish) + (rows[a]!.t.duration_days > 0 ? sc.dayPx : sc.dayPx / 2);
          const x2 = x(ss.start) + (rows[b]!.t.duration_days > 0 ? 0 : sc.dayPx / 2 - 6);
          const mid = Math.max(x1 + 6, Math.min(x2 - 6, x1 + 10));
          return (
            <path
              key={`${l.predecessor_id}-${l.successor_id}`}
              d={`M${x1},${yMid(lineFor(a))} H${mid} V${yMid(lineFor(b))} H${x2}`}
              fill="none"
              className="stroke-link-line"
              strokeWidth={1.2}
              markerEnd="url(#arrow)"
            />
          );
        })}
        {/* Stage summary bars */}
        {summaries.map((g) => {
          const bx = x(g.start);
          const bw = (dayIndex(g.start, g.finish) + 1) * sc.dayPx;
          const y = yMid(g.i);
          return (
            <g key={`sum${g.stage.id}`}>
              <title>{`${g.stage.name}: ${formatPlainDate(g.start)} to ${formatPlainDate(g.finish)}, ${g.percent}% done`}</title>
              <rect x={bx} y={y - 4} width={bw} height={8} className="fill-charcoal" />
              <rect
                x={bx}
                y={y - 4}
                width={(bw * g.percent) / 100}
                height={8}
                className="fill-network"
              />
              <path d={`M${bx},${y + 4} v6 l6,-6 z`} className="fill-charcoal" />
              <path d={`M${bx + bw},${y + 4} v6 l-6,-6 z`} className="fill-charcoal" />
            </g>
          );
        })}
        {/* Bars and milestones */}
        {rows.map((r, row) => {
          const i = lineFor(row);
          const colour = r.s.critical ? 'iron' : 'network';
          const soft = r.s.critical ? 'fill-bar-critical' : 'fill-bar';
          const strokeCls = colour === 'iron' ? 'stroke-iron' : 'stroke-network';
          const fillCls = colour === 'iron' ? 'fill-iron' : 'fill-network';
          const title = `${r.t.name}: ${formatPlainDate(r.s.start)}${
            r.t.duration_days > 0 ? ` to ${formatPlainDate(r.s.finish)}` : ''
          }, ${r.t.percent_complete}% done${r.s.critical ? ', critical' : `, ${r.s.floatDays} days float`}`;
          if (r.t.duration_days <= 0) {
            const cx = x(r.s.start) + sc.dayPx / 2;
            const cy = yMid(i);
            return (
              <a
                key={r.t.id}
                href={hrefFor(r.t.id)}
                data-drag-id={drag ? r.t.id : undefined}
                data-start={r.s.start}
                data-finish={r.s.finish}
                className={drag ? 'cursor-grab' : undefined}
              >
                <title>{title}</title>
                <path
                  d={`M${cx},${cy - 8} L${cx + 8},${cy} L${cx},${cy + 8} L${cx - 8},${cy} z`}
                  className={`${r.t.percent_complete >= 100 ? fillCls : 'fill-surface'} ${strokeCls}`}
                  strokeWidth={2}
                />
              </a>
            );
          }
          const bx = x(r.s.start);
          const bw = (dayIndex(r.s.start, r.s.finish) + 1) * sc.dayPx;
          return (
            <a
              key={r.t.id}
              href={hrefFor(r.t.id)}
              data-drag-id={drag ? r.t.id : undefined}
              data-start={r.s.start}
              data-finish={r.s.finish}
              className={drag ? 'cursor-grab' : undefined}
            >
              <title>{title}</title>
              <rect
                data-bar=""
                x={bx}
                y={yMid(i) - 8}
                width={bw}
                height={16}
                rx={4}
                className={`${soft} ${strokeCls}`}
              />
              <rect
                x={bx}
                y={yMid(i) - 8}
                width={(bw * r.t.percent_complete) / 100}
                height={16}
                rx={4}
                className={fillCls}
              />
              {drag && (
                <rect
                  data-handle="resize"
                  x={bx + bw - Math.min(8, bw / 3)}
                  y={yMid(i) - 10}
                  width={Math.min(8, bw / 3) + 4}
                  height={20}
                  fill="transparent"
                  className="cursor-ew-resize"
                />
              )}
            </a>
          );
        })}
        {todayIn && (
          <g>
            <line
              x1={x(today) + sc.dayPx / 2}
              x2={x(today) + sc.dayPx / 2}
              y1={HEAD - 4}
              y2={height}
              className="stroke-iron"
              strokeDasharray="4 3"
            />
            <text x={x(today) + sc.dayPx / 2 + 3} y={HEAD - 6} className="fill-iron" fontSize={11}>
              Today
            </text>
          </g>
        )}
      </svg>
    </GanttDrag>
  );
}
