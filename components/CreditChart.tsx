import { formatPlainDate } from '@/lib/time';

/**
 * A step line of a client's credit balance over time. Plain SVG drawn on the server, coloured
 * with the theme tokens so it works in light and dark mode. The table beneath it on the page
 * holds the same figures for screen readers.
 */
export function CreditChart({
  history,
  unit,
  low,
}: {
  history: { date: string; balance: number }[];
  unit: string;
  low?: number;
}) {
  const first = history[0];
  const last = history[history.length - 1];
  if (!first || !last || history.length < 2) return null;
  const W = 640;
  const H = 200;
  const pad = { l: 44, r: 12, t: 12, b: 28 };
  const t = (d: string) => new Date(`${d}T00:00:00Z`).getTime();
  const x0 = t(first.date);
  const x1 = Math.max(t(last.date), x0 + 86_400_000);
  const values = history.map((h) => h.balance);
  const max = Math.max(...values, low ?? 0, 1);
  const min = Math.min(...values, 0);
  const x = (d: string) => pad.l + ((t(d) - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + ((max - v) / (max - min)) * (H - pad.t - pad.b);
  let path = `M${x(first.date)},${y(first.balance)}`;
  for (const h of history.slice(1)) path += ` H${x(h.date)} V${y(h.balance)}`;
  const ticks = [min, (min + max) / 2, max].map((v) => Math.round(v * 10) / 10);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${unit} balance from ${formatPlainDate(first.date)} to ${formatPlainDate(last.date)}, now ${last.balance}`}
      className="h-auto w-full text-muted"
    >
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={y(v)}
            y2={y(v)}
            className="stroke-line"
            strokeWidth={1}
          />
          <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px]">
            {v}
          </text>
        </g>
      ))}
      {low !== undefined && low > 0 && (
        <line
          x1={pad.l}
          x2={W - pad.r}
          y1={y(low)}
          y2={y(low)}
          className="stroke-iron"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
      )}
      <path d={path} fill="none" className="stroke-network" strokeWidth={2} />
      <text x={pad.l} y={H - 8} className="fill-muted text-[11px]">
        {formatPlainDate(first.date)}
      </text>
      <text x={W - pad.r} y={H - 8} textAnchor="end" className="fill-muted text-[11px]">
        {formatPlainDate(last.date)}
      </text>
    </svg>
  );
}
