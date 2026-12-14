import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Dashboard pieces, drawn as plain SVG on the server: no chart library, colour tokens only (so
 * dark mode works), one series colour (network blue), and status colours kept for red / amber /
 * green, which always come with a shape and a word, never colour alone. Every mark has a <title>
 * for a hover tooltip and the numbers are also written out as text.
 */

export type Rag = 'red' | 'amber' | 'green';

const RAG_STROKE: Record<Rag | 'neutral', string> = {
  red: 'stroke-iron',
  amber: 'stroke-amber',
  green: 'stroke-ok',
  neutral: 'stroke-network',
};
const RAG_TEXT: Record<Rag, string> = { red: 'text-iron', amber: 'text-amber', green: 'text-ok' };
const RAG_SOFT: Record<Rag, string> = {
  red: 'bg-iron-soft',
  amber: 'bg-amber-soft',
  green: 'bg-ok-soft',
};
const RAG_WORD: Record<Rag, string> = { red: 'Act now', amber: 'Watch', green: 'On track' };

/** A shape per status, so red / amber / green never relies on colour alone. */
function RagIcon({ rag }: { rag: Rag }) {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
      {rag === 'green' && <circle cx="6" cy="6" r="5" className="fill-ok" />}
      {rag === 'amber' && <path d="M6 1 L11 11 L1 11 Z" className="fill-amber" />}
      {rag === 'red' && <rect x="1.5" y="1.5" width="9" height="9" rx="1" className="fill-iron" />}
    </svg>
  );
}

export function RagBadge({ rag, children }: { rag: Rag; children?: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 whitespace-nowrap py-0.5 text-xs font-semibold ${RAG_SOFT[rag]} ${RAG_TEXT[rag]}`}
    >
      <RagIcon rag={rag} />
      {children ?? RAG_WORD[rag]}
    </span>
  );
}

/** A headline number with its status. */
export function RagTile({
  rag,
  title,
  value,
  note,
  href,
}: {
  rag?: Rag;
  title: string;
  value: string;
  note?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
        {rag && <RagBadge rag={rag} />}
      </div>
      <p className="mt-1 font-display text-2xl font-semibold">{value}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </>
  );
  const cls = 'block rounded-tile border border-line bg-surface p-4';
  return href ? (
    <Link href={href} className={`${cls} hover:border-network`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * A speedometer: a half-circle filled to `percent` (0–100), coloured by status. The number is
 * written in the middle in text ink.
 */
export function Gauge({
  percent,
  label,
  caption,
  rag,
}: {
  percent: number | null;
  label: string;
  caption?: string;
  rag?: Rag;
}) {
  const p = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const r = 40;
  const length = Math.PI * r;
  return (
    <figure className="flex flex-col items-center rounded-tile border border-line bg-surface p-4 text-center">
      <svg
        viewBox="0 0 100 58"
        className="w-full max-w-44"
        role="img"
        aria-label={`${label}: ${percent === null ? 'no data yet' : `${Math.round(p)}%`}`}
      >
        <title>{`${label}: ${percent === null ? 'no data yet' : `${Math.round(p)}%`}`}</title>
        <path
          d="M10 50 A40 40 0 0 1 90 50"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-shade"
        />
        {percent !== null && p > 0 && (
          <path
            d="M10 50 A40 40 0 0 1 90 50"
            fill="none"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${(p / 100) * length} ${length}`}
            className={RAG_STROKE[rag ?? 'neutral']}
          />
        )}
        <text
          x="50"
          y="47"
          textAnchor="middle"
          className="fill-charcoal font-display text-[15px] font-semibold"
        >
          {percent === null ? '–' : `${Math.round(p)}%`}
        </text>
      </svg>
      <figcaption className="mt-1 text-sm font-semibold">{label}</figcaption>
      {caption && <p className="text-xs text-muted">{caption}</p>}
      {rag && percent !== null && (
        <div className="mt-2">
          <RagBadge rag={rag} />
        </div>
      )}
    </figure>
  );
}

/** Horizontal bars, one series: label on the left, value written on the right. */
export function BarList({
  items,
  empty = 'Nothing yet.',
}: {
  items: { label: string; value: number; display: string; href?: string; critical?: boolean }[];
  empty?: string;
}) {
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li
          key={i.label}
          className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 text-sm"
        >
          {i.href ? (
            <Link href={i.href} className="truncate underline-offset-4 hover:underline">
              {i.label}
            </Link>
          ) : (
            <span className="truncate">{i.label}</span>
          )}
          <svg
            viewBox="0 0 100 10"
            preserveAspectRatio="none"
            className="h-3 w-full"
            aria-hidden="true"
          >
            <title>{`${i.label}: ${i.display}`}</title>
            <rect x="0" y="0" width="100" height="10" rx="2" className="fill-shade" />
            {i.value > 0 && (
              <rect
                x="0"
                y="0"
                width={Math.max((i.value / max) * 100, 1.5)}
                height="10"
                rx="2"
                className={i.critical ? 'fill-iron' : 'fill-network'}
              />
            )}
          </svg>
          <span className="tabular-nums">{i.display}</span>
        </li>
      ))}
    </ul>
  );
}

/** Columns over time (one series), labelled underneath, with the value on hover and above. */
export function Columns({
  items,
  caption,
}: {
  items: { label: string; value: number; display: string }[];
  caption: string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  const w = 100 / Math.max(items.length, 1);
  return (
    <figure>
      <svg
        viewBox="0 0 100 52"
        className="h-44 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label={caption}
      >
        <line x1="0" y1="44" x2="100" y2="44" strokeWidth="0.3" className="stroke-line" />
        {items.map((i, n) => {
          const h = (i.value / max) * 40;
          return (
            <g key={i.label}>
              <title>{`${i.label}: ${i.display}`}</title>
              <rect
                x={n * w + w * 0.2}
                y={44 - h}
                width={w * 0.6}
                height={Math.max(h, i.value > 0 ? 0.6 : 0)}
                rx="0.8"
                className="fill-network"
              />
              <rect x={n * w} y="0" width={w} height="44" className="fill-transparent" />
            </g>
          );
        })}
      </svg>
      <div
        className="grid text-center text-xs text-muted"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((i) => (
          <span key={i.label}>
            <span className="block font-semibold text-charcoal tabular-nums">{i.display}</span>
            {i.label}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  );
}

/** A dashboard section: a heading, an "open" link to the full page, then its content. */
export function DashSection({
  title,
  href,
  linkText = 'Open',
  children,
}: {
  title: string;
  href?: string;
  linkText?: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-10" aria-label={title}>
      <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-line pb-2">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {href && (
          <Link href={href} className="text-sm text-network underline-offset-4 hover:underline">
            {linkText} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
