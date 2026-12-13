import { scoreBand } from '@/lib/discovery';

/** A ring showing a 0-100 score. Colour tokens only, so it works in light and dark mode. */
export function ScoreDial({ label, score }: { label: string; score: number | null }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const band = scoreBand(score);
  const stroke = band === 'good' ? 'stroke-ok' : band === 'fair' ? 'stroke-network' : 'stroke-iron';
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg
        viewBox="0 0 84 84"
        className="size-24"
        role="img"
        aria-label={`${label}: ${score === null ? 'not scored' : `${score} out of 100`}`}
      >
        <circle cx={42} cy={42} r={r} fill="none" className="stroke-line" strokeWidth={8} />
        {score !== null && (
          <circle
            cx={42}
            cy={42}
            r={r}
            fill="none"
            className={stroke}
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={`${(c * score) / 100} ${c}`}
            transform="rotate(-90 42 42)"
          />
        )}
        <text
          x={42}
          y={48}
          textAnchor="middle"
          fontSize={20}
          fontWeight={700}
          className="fill-charcoal"
        >
          {score ?? '–'}
        </text>
      </svg>
      <figcaption className="text-sm font-medium">{label}</figcaption>
    </figure>
  );
}
