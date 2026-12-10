import { dayIndex, ganttScale } from '@/lib/gantt';
import type { Schedule } from '@/lib/programme';
import { formatPlainDate } from '@/lib/time';

/**
 * A server-drawn SVG Gantt chart. Bars and milestones link to their task; critical work is iron
 * red, other work network blue, with the completed part filled. SVG attributes (not style="")
 * keep it inside the strict Content Security Policy.
 */
export function Gantt({
  tasks,
  links,
  schedule,
  today,
  nonWorking,
  hrefFor,
}: {
  tasks: { id: string; name: string; duration_days: number; percent_complete: number }[];
  links: { predecessor_id: string; successor_id: string }[];
  schedule: Schedule;
  today: string;
  nonWorking: string[];
  hrefFor: (taskId: string) => string;
}) {
  if (tasks.length === 0) return null;
  const rows = tasks.map((t) => ({ t, s: schedule.tasks.get(t.id)! }));
  const first = rows.reduce((m, r) => (r.s.start < m ? r.s.start : m), rows[0]!.s.start);
  const last = rows.reduce((m, r) => (r.s.finish > m ? r.s.finish : m), schedule.finish ?? first);
  const sc = ganttScale(first, last);
  const LABEL = 230;
  const ROW = 30;
  const HEAD = 44;
  const width = LABEL + sc.days * sc.dayPx + 60;
  const height = HEAD + rows.length * ROW + 8;
  const x = (date: string) => LABEL + dayIndex(sc.from, date) * sc.dayPx;
  const rowOf = new Map(rows.map((r, i) => [r.t.id, i]));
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
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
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
            <path d="M0,0 L8,4 L0,8 z" fill="#5b636b" />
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
            fill="#f4f2ed"
          />
        ))}
        {/* Row stripes and labels */}
        {rows.map((r, i) => (
          <g key={r.t.id}>
            <line
              x1={0}
              x2={width}
              y1={HEAD + (i + 1) * ROW}
              y2={HEAD + (i + 1) * ROW}
              stroke="#efece6"
            />
            <a href={hrefFor(r.t.id)}>
              <text x={10} y={yMid(i) + 4} fill="#1565b8">
                {r.t.name.length > 30 ? `${r.t.name.slice(0, 29)}…` : r.t.name}
              </text>
            </a>
          </g>
        ))}
        {/* Month and week scale */}
        <line x1={LABEL} x2={LABEL} y1={0} y2={height} stroke="#e3e0d9" />
        {sc.months.map((m) => (
          <text key={`m${m.x}`} x={LABEL + m.x + 4} y={16} fill="#2b3238" fontWeight={600}>
            {m.label}
          </text>
        ))}
        {sc.weeks.map((w) => (
          <g key={`w${w.x}`}>
            <line x1={LABEL + w.x} x2={LABEL + w.x} y1={22} y2={height} stroke="#e3e0d9" />
            <text x={LABEL + w.x + 3} y={36} fill="#5b636b" fontSize={11}>
              {w.label}
            </text>
          </g>
        ))}
        <line x1={0} x2={width} y1={HEAD} y2={HEAD} stroke="#e3e0d9" />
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
              d={`M${x1},${yMid(a)} H${mid} V${yMid(b)} H${x2}`}
              fill="none"
              stroke="#8a9198"
              strokeWidth={1.2}
              markerEnd="url(#arrow)"
            />
          );
        })}
        {/* Bars and milestones */}
        {rows.map((r, i) => {
          const colour = r.s.critical ? '#a5291a' : '#1565b8';
          const soft = r.s.critical ? '#f6d9d5' : '#d6e6f8';
          const title = `${r.t.name}: ${formatPlainDate(r.s.start)}${
            r.t.duration_days > 0 ? ` to ${formatPlainDate(r.s.finish)}` : ''
          }, ${r.t.percent_complete}% done${r.s.critical ? ', critical' : `, ${r.s.floatDays} days float`}`;
          if (r.t.duration_days <= 0) {
            const cx = x(r.s.start) + sc.dayPx / 2;
            const cy = yMid(i);
            return (
              <a key={r.t.id} href={hrefFor(r.t.id)}>
                <title>{title}</title>
                <path
                  d={`M${cx},${cy - 8} L${cx + 8},${cy} L${cx},${cy + 8} L${cx - 8},${cy} z`}
                  fill={r.t.percent_complete >= 100 ? colour : '#ffffff'}
                  stroke={colour}
                  strokeWidth={2}
                />
              </a>
            );
          }
          const bx = x(r.s.start);
          const bw = (dayIndex(r.s.start, r.s.finish) + 1) * sc.dayPx;
          return (
            <a key={r.t.id} href={hrefFor(r.t.id)}>
              <title>{title}</title>
              <rect
                x={bx}
                y={yMid(i) - 8}
                width={bw}
                height={16}
                rx={4}
                fill={soft}
                stroke={colour}
              />
              <rect
                x={bx}
                y={yMid(i) - 8}
                width={(bw * r.t.percent_complete) / 100}
                height={16}
                rx={4}
                fill={colour}
              />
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
              stroke="#a5291a"
              strokeDasharray="4 3"
            />
            <text x={x(today) + sc.dayPx / 2 + 3} y={HEAD - 6} fill="#a5291a" fontSize={11}>
              Today
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
