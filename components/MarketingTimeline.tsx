import { addDays, formatPlainDate, weekStart } from '@/lib/time';
import { isLate } from '@/lib/marketing-plan';

export type TimelineItem = {
  id: string;
  ref: string;
  title: string;
  workstream: string | null;
  kind: string;
  status: string;
  start_on: string | null;
  due_on: string | null;
};

const LABEL = 300;
const WEEK = 26;
const ROW = 26;
const HEAD = 40;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const days = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * The plan as weekly bars, grouped by workstream: a bar from start to due, a diamond for a
 * milestone. Done is green, late red, blocked amber, the rest network blue; today is a line.
 * SVG attributes (not style="") so the strict CSP holds.
 */
export function MarketingTimeline({ items, today }: { items: TimelineItem[]; today: string }) {
  const dated = items.filter((i) => i.due_on && i.status !== 'dropped');
  if (!dated.length) return null;
  const firstDay = dated.map((i) => i.start_on ?? i.due_on!).sort()[0]!;
  const lastDay = dated
    .map((i) => i.due_on!)
    .sort()
    .at(-1)!;
  const first = weekStart(firstDay);
  const weeks = Math.max(4, Math.ceil((days(first, lastDay) + 1) / 7));
  const x = (date: string) => LABEL + (days(first, date) / 7) * WEEK;

  const groups = new Map<string, TimelineItem[]>();
  for (const i of dated) {
    const k = i.workstream ?? 'Other';
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  const rows: ({ kind: 'group'; name: string } | { kind: 'item'; item: TimelineItem })[] = [];
  for (const [name, list] of groups) {
    rows.push({ kind: 'group', name });
    for (const item of list.sort((a, b) => (a.due_on! < b.due_on! ? -1 : 1)))
      rows.push({ kind: 'item', item });
  }
  const width = LABEL + weeks * WEEK + 8;
  const height = HEAD + rows.length * ROW + 4;

  const months: { label: string; at: number }[] = [];
  for (let w = 0; w < weeks; w++) {
    const d = addDays(first, w * 7);
    const prev = w === 0 ? null : addDays(first, (w - 1) * 7);
    if (!prev || prev.slice(5, 7) !== d.slice(5, 7))
      months.push({ label: `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`, at: w });
  }

  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Timeline from ${formatPlainDate(first)} to ${formatPlainDate(lastDay)}`}
        className="block text-xs"
      >
        {Array.from({ length: weeks }, (_, w) => (
          <rect
            key={w}
            x={LABEL + w * WEEK}
            y={HEAD}
            width={WEEK}
            height={height - HEAD}
            className={w % 2 ? 'fill-stripe' : 'fill-surface'}
          />
        ))}
        {months.map((m) => (
          <g key={m.at}>
            <line
              x1={LABEL + m.at * WEEK}
              x2={LABEL + m.at * WEEK}
              y1={10}
              y2={height}
              className="stroke-line"
            />
            <text x={LABEL + m.at * WEEK + 4} y={26} className="fill-muted font-medium">
              {m.label}
            </text>
          </g>
        ))}
        {rows.map((r, n) => {
          const y = HEAD + n * ROW;
          if (r.kind === 'group')
            return (
              <g key={`g-${r.name}`}>
                <rect x={0} y={y} width={LABEL} height={ROW} className="fill-paper" />
                <text x={10} y={y + 17} className="fill-charcoal font-semibold">
                  {r.name}
                </text>
              </g>
            );
          const i = r.item;
          const late = isLate(i, today);
          const tone =
            i.status === 'done'
              ? 'fill-ok'
              : late
                ? 'fill-iron'
                : i.status === 'blocked'
                  ? 'fill-amber'
                  : 'fill-network';
          const end = x(addDays(i.due_on!, 1));
          const start = i.start_on ? x(i.start_on) : end - WEEK / 7;
          const label = `${i.ref} ${i.title}`;
          return (
            <g key={i.id}>
              <title>{`${label}: ${i.start_on ? `${formatPlainDate(i.start_on)} to ` : 'due '}${formatPlainDate(i.due_on!)}`}</title>
              <a href={`/marketing/items/${i.id}`}>
                <text x={18} y={y + 17} className="fill-network">
                  {label.length > 40 ? `${label.slice(0, 39)}…` : label}
                </text>
              </a>
              {i.kind === 'milestone' ? (
                <rect
                  x={end - 6}
                  y={y + 7}
                  width={11}
                  height={11}
                  transform={`rotate(45 ${end - 0.5} ${y + 12.5})`}
                  className={tone}
                />
              ) : (
                <rect
                  x={start}
                  y={y + 7}
                  width={Math.max(4, end - start)}
                  height={12}
                  rx={3}
                  className={tone}
                />
              )}
            </g>
          );
        })}
        {today >= first && days(first, today) <= weeks * 7 && (
          <line
            x1={x(today)}
            x2={x(today)}
            y1={HEAD - 6}
            y2={height}
            className="stroke-iron"
            strokeWidth={2}
          />
        )}
      </svg>
    </div>
  );
}
