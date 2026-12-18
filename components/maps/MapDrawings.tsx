'use client';
import { useRef, useState, type PointerEvent } from 'react';
import {
  LAYOUT,
  layoutSwimlane,
  minutesLabel,
  VALUE_LABEL,
  type Lane,
  type Step,
} from '@/lib/maps';
import { formatPence } from '@/components/maps/kit';

const VALUE_CLS: Record<Step['value'], string> = {
  adds: 'fill-ok-soft stroke-ok',
  needed: 'fill-surface stroke-link-line',
  waste: 'fill-iron-soft stroke-iron',
};

/**
 * Small shapes drawn as lines, not font characters, so a printed or saved map uses Montserrat only
 * (REQ-114) and every mark still has a shape as well as a colour.
 */
type GlyphKind = Step['value'] | 'decision' | 'wait' | 'measured';
function GlyphShape({ kind }: { kind: GlyphKind }) {
  switch (kind) {
    case 'adds':
      return <circle cx={5} cy={5} r={4} className="fill-current" />;
    case 'needed':
      return <rect x={1} y={1} width={8} height={8} className="fill-current" />;
    case 'waste':
      return <polygon points="5,1 9.5,9 0.5,9" className="fill-current" />;
    case 'decision':
      return <polygon points="5,0 10,5 5,10 0,5" className="fill-current" />;
    case 'wait':
      return <path d="M1,1 H9 L5,5 L9,9 H1 L5,5 Z" className="fill-current" />;
    case 'measured':
      return <path d="M1,5 L4,8 L9,1.5" className="fill-none stroke-current" strokeWidth={1.8} />;
  }
}
/** A glyph inside an SVG drawing, in a box of the given size with its top-left corner at x, y. */
function Glyph({ kind, x, y, size = 9 }: { kind: GlyphKind; x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${size / 10})`} aria-hidden>
      <GlyphShape kind={kind} />
    </g>
  );
}
/** The same glyph in a line of text (the legend). */
function Icon({ kind }: { kind: GlyphKind | 'rework' }) {
  return (
    <svg
      width={10}
      height={10}
      viewBox="0 0 10 10"
      className="mr-1 inline-block align-[-1px]"
      aria-hidden
    >
      {kind === 'rework' ? (
        <line
          x1={0}
          y1={5}
          x2={10}
          y2={5}
          className="stroke-iron"
          strokeDasharray="3 2"
          strokeWidth={1.5}
        />
      ) : (
        <GlyphShape kind={kind} />
      )}
    </svg>
  );
}

/** Wraps a step name onto up to three lines of about 18 characters. */
function lines(name: string, width = 18): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of name.split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > width && cur) {
      out.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  return out.length > 3 ? [...out.slice(0, 2), `${out[2]}…`] : out;
}

/**
 * The swimlane drawing (REQ-112), laid out from the steps alone: one row per lane, one column per
 * step, so the same steps always give the same picture. Clicking a step opens it; dragging a step
 * sideways moves it earlier or later within its lane. Shapes and words, never colour alone.
 */
export function Swimlane({
  lanes,
  steps,
  selected,
  stepHref,
  onMove,
  showCost = true,
  removed,
  changed,
  marks,
  title,
  fit = false,
}: {
  /** Shrink to the page width (print and image views). */
  fit?: boolean;
  lanes: Lane[];
  steps: Step[];
  selected?: string | null;
  /** Link prefix; the step id is added to the end. */
  stepHref?: string;
  onMove?: (stepId: string, by: number) => Promise<void>;
  /** Lane costs are internal: the client portal leaves them out. */
  showCost?: boolean;
  removed?: Set<string>;
  changed?: Set<string>;
  /** Steps that are part of a recommendation (REQ-146): step id to the build type's name. */
  marks?: Map<string, string>;
  title: string;
}) {
  const L = LAYOUT;
  const hrefFor = stepHref ? (id: string) => `${stepHref}${id}` : undefined;
  const { width, height, placed, arrows } = layoutSwimlane(lanes, steps);
  const [drag, setDrag] = useState<{ id: string; x0: number; dx: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const centre = (p: (typeof placed)[number]) => ({
    x: p.x + L.boxW / 2,
    y: p.lane * L.laneHeight + L.laneHeight / 2,
  });
  const scale = () => {
    const r = svg.current?.getBoundingClientRect();
    return r && r.width ? width / r.width : 1;
  };
  const down = (id: string) => (e: PointerEvent<SVGGElement>) => {
    if (!onMove || busy) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ id, x0: e.clientX, dx: 0 });
  };
  const moveP = (e: PointerEvent<SVGSVGElement>) => {
    if (drag) setDrag({ ...drag, dx: (e.clientX - drag.x0) * scale() });
  };
  const up = async () => {
    if (!drag || !onMove) return setDrag(null);
    const by = Math.round(drag.dx / L.column);
    const d = drag;
    setDrag(null);
    if (Math.abs(d.dx) < 6) {
      if (hrefFor) window.location.assign(hrefFor(d.id));
      return;
    }
    if (by) {
      const p = placed.find((x) => x.step.id === d.id)!;
      // How many of the lane's own steps the drop passed over.
      const steps = placed.filter(
        (x) =>
          x.lane === p.lane &&
          (by > 0
            ? x.column > p.column && x.column <= p.column + by
            : x.column < p.column && x.column >= p.column + by),
      ).length;
      if (steps) {
        setBusy(true);
        await onMove(d.id, by > 0 ? steps : -steps);
        setBusy(false);
      }
    }
  };
  return (
    <figure className="overflow-x-auto">
      <svg
        ref={svg}
        role="img"
        aria-label={`Swimlane map: ${title}. ${steps.length} steps in ${lanes.length} lanes.`}
        viewBox={`0 0 ${width} ${height + 2}`}
        width={fit ? '100%' : width}
        height={fit ? undefined : height + 2}
        className="font-sans"
        onPointerMove={moveP}
        onPointerUp={up}
        onPointerLeave={() => setDrag(null)}
      >
        <defs>
          <marker
            id="arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" className="fill-charcoal" />
          </marker>
        </defs>
        {lanes.map((l, i) => (
          <g key={l.id}>
            <rect
              x={0}
              y={i * L.laneHeight}
              width={width}
              height={L.laneHeight}
              className={`${i % 2 ? 'fill-stripe' : 'fill-surface'} stroke-line`}
            />
            <text
              x={10}
              y={i * L.laneHeight + L.laneHeight / 2}
              className="fill-charcoal text-[13px] font-semibold"
            >
              {l.name}
            </text>
            <text
              x={10}
              y={i * L.laneHeight + L.laneHeight / 2 + 16}
              className="fill-muted text-[11px]"
            >
              {l.kind === 'system' ? 'System' : 'Role'}
              {!showCost
                ? ''
                : ` · ${formatPence(Math.round(Number(l.hourly_cost) * 100))} an hour`}
            </text>
          </g>
        ))}
        {arrows.map((a, i) => {
          const f = centre(a.from);
          const t = centre(a.to);
          if (a.back) {
            const yTop = Math.min(f.y, t.y) - L.boxH / 2 - 12;
            return (
              <g key={i}>
                <path
                  d={`M${f.x},${f.y - L.boxH / 2} L${f.x},${yTop} L${t.x},${yTop} L${t.x},${t.y - L.boxH / 2}`}
                  className="fill-none stroke-iron"
                  strokeDasharray="5 3"
                  markerEnd="url(#arrow)"
                />
                <text
                  x={(f.x + t.x) / 2}
                  y={yTop - 4}
                  textAnchor="middle"
                  className="fill-iron text-[11px]"
                >
                  Rework loop: {a.label}
                </text>
              </g>
            );
          }
          const x1 = f.x + L.boxW / 2;
          const x2 = t.x - L.boxW / 2;
          const midX = (x1 + x2) / 2;
          return (
            <g key={i}>
              <path
                d={`M${x1},${f.y} L${midX},${f.y} L${midX},${t.y} L${x2},${t.y}`}
                className="fill-none stroke-charcoal"
                markerEnd="url(#arrow)"
              />
              {a.label ? (
                <text x={midX + 4} y={(f.y + t.y) / 2 - 4} className="fill-charcoal text-[11px]">
                  {a.label}
                </text>
              ) : null}
            </g>
          );
        })}
        {placed.map((p) => {
          const s = p.step;
          const dx = drag?.id === s.id ? drag.dx : 0;
          const isSel = selected === s.id;
          const cls = removed?.has(s.id)
            ? 'fill-shade stroke-muted'
            : changed?.has(s.id)
              ? 'fill-amber-soft stroke-amber'
              : VALUE_CLS[s.value];
          const shape =
            s.kind === 'decision' ? (
              <polygon
                points={`${L.boxW / 2},0 ${L.boxW},${L.boxH / 2} ${L.boxW / 2},${L.boxH} 0,${L.boxH / 2}`}
                className={cls}
                strokeWidth={isSel ? 3 : 1.5}
              />
            ) : (
              <rect
                width={L.boxW}
                height={L.boxH}
                rx={s.kind === 'start' || s.kind === 'end' ? L.boxH / 2 : s.kind === 'wait' ? 2 : 8}
                className={cls}
                strokeDasharray={s.kind === 'wait' ? '4 3' : undefined}
                strokeWidth={isSel ? 3 : 1.5}
              />
            );
          const label = `${s.name}. ${VALUE_LABEL[s.value]}. Touch ${minutesLabel(s.touch_minutes)}, wait ${minutesLabel(s.wait_minutes)}${s.measured ? ', measured' : ''}${removed?.has(s.id) ? '. Removed in the to be map' : ''}${changed?.has(s.id) ? '. Changed in the to be map' : ''}${marks?.has(s.id) ? `. Recommended: ${marks.get(s.id)}` : ''}`;
          const body = (
            <g
              transform={`translate(${p.x + dx},${p.y})`}
              onPointerDown={down(s.id)}
              className={onMove ? 'cursor-grab' : undefined}
              data-step={s.id}
            >
              <title>{label}</title>
              {shape}
              {marks?.has(s.id) ? (
                <g transform={`translate(${L.boxW - 8},-6)`} data-rec-mark="true">
                  <circle r={8} className="fill-network stroke-surface" strokeWidth={1.5} />
                  <text y={4} textAnchor="middle" className="fill-surface text-[10px] font-bold">
                    {marks.get(s.id) === 'Fix first' ? 'F' : 'B'}
                  </text>
                </g>
              ) : null}
              <g className="text-muted">
                {s.kind === 'task' || s.kind === 'wait' ? (
                  <Glyph kind={s.value} x={6} y={5} />
                ) : null}
                {s.kind === 'wait' ? <Glyph kind="wait" x={18} y={5} /> : null}
                {s.measured ? <Glyph kind="measured" x={L.boxW - 15} y={5} /> : null}
              </g>
              <text x={s.kind === 'wait' ? 30 : 18} y={13} className="fill-muted text-[10px]">
                {s.kind === 'task' || s.kind === 'wait'
                  ? minutesLabel(s.kind === 'wait' ? s.wait_minutes : s.touch_minutes)
                  : ''}
              </text>
              {lines(s.name).map((t, k) => (
                <text
                  key={k}
                  x={L.boxW / 2}
                  y={28 + k * 12}
                  textAnchor="middle"
                  className={`fill-charcoal text-[11px] ${removed?.has(s.id) ? 'line-through' : ''}`}
                >
                  {t}
                </text>
              ))}
            </g>
          );
          return hrefFor && !onMove ? (
            <a key={s.id} href={hrefFor(s.id)} aria-label={`Open step: ${s.name}`}>
              {body}
            </a>
          ) : (
            <g
              key={s.id}
              role={hrefFor ? 'link' : undefined}
              aria-label={hrefFor ? `Open step: ${s.name}` : undefined}
              tabIndex={hrefFor ? 0 : undefined}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hrefFor) window.location.assign(hrefFor(s.id));
              }}
            >
              {body}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
        <span>
          <Icon kind="adds" />
          Adds value
        </span>
        <span>
          <Icon kind="needed" />
          Needed
        </span>
        <span>
          <Icon kind="waste" />
          Waste
        </span>
        <span>
          <Icon kind="decision" />
          Decision
        </span>
        <span>
          <Icon kind="wait" />
          Wait
        </span>
        <span>
          <Icon kind="rework" />
          Rework loop
        </span>
        <span>
          <Icon kind="measured" />
          Measured (otherwise estimated)
        </span>
        {onMove ? (
          <span>Drag a step sideways to move it within its lane; click to open it.</span>
        ) : null}
      </figcaption>
    </figure>
  );
}

/**
 * The value stream view (REQ-113): each step on the main path in order, working time above the
 * line and waiting time below, with the totals.
 */
export function ValueStream({
  steps,
  totals,
}: {
  steps: Step[];
  totals: { lead: number; touch: number; wait: number; efficiency: number; handoffs: number };
}) {
  const shown = steps.filter((s) => s.kind !== 'start' && s.kind !== 'end');
  const maxTouch = Math.max(1, ...shown.map((s) => s.touch_minutes));
  const maxWait = Math.max(1, ...shown.map((s) => s.wait_minutes));
  const H = 90;
  const W = 110;
  // Working and waiting time each have their own scale, so short tasks stay visible next to long waits.
  const up = (m: number) => (m ? Math.max(3, (m / maxTouch) * H) : 0);
  const down = (m: number) => (m ? Math.max(3, Math.sqrt(m / maxWait) * H) : 0);
  return (
    <figure className="overflow-x-auto">
      <svg
        role="img"
        aria-label={`Value stream: working time ${minutesLabel(totals.touch)}, waiting time ${minutesLabel(totals.wait)}, lead time ${minutesLabel(totals.lead)}.`}
        viewBox={`0 0 ${shown.length * W + 20} ${H * 2 + 70}`}
        width={shown.length * W + 20}
        height={H * 2 + 70}
      >
        <line
          x1={0}
          x2={shown.length * W + 20}
          y1={H + 30}
          y2={H + 30}
          className="stroke-charcoal"
        />
        <text x={4} y={12} className="fill-muted text-[11px]">
          Working time (above the line)
        </text>
        <text x={4} y={H * 2 + 62} className="fill-muted text-[11px]">
          Waiting time (below the line)
        </text>
        {shown.map((s, i) => {
          const x = 10 + i * W;
          const upH = up(s.touch_minutes);
          const dn = down(s.wait_minutes);
          return (
            <g key={s.id}>
              <title>{`${s.name}: working ${minutesLabel(s.touch_minutes)}, waiting ${minutesLabel(s.wait_minutes)}`}</title>
              <rect
                x={x + 20}
                y={H + 30 - upH}
                width={W - 50}
                height={upH}
                className={
                  s.value === 'adds'
                    ? 'fill-ok'
                    : s.value === 'waste'
                      ? 'fill-iron'
                      : 'fill-network'
                }
              />
              <rect
                x={x + 20}
                y={H + 30}
                width={W - 50}
                height={dn}
                className="fill-bar-critical stroke-iron"
              />
              <text
                x={x + W / 2 - 5}
                y={H + 26 - upH}
                textAnchor="middle"
                className="fill-charcoal text-[10px]"
              >
                {minutesLabel(s.touch_minutes)}
              </text>
              <text
                x={x + W / 2 - 5}
                y={H + 44 + dn}
                textAnchor="middle"
                className="fill-charcoal text-[10px]"
              >
                {s.wait_minutes ? minutesLabel(s.wait_minutes) : ''}
              </text>
              <text x={x + W / 2 - 5} y={22} textAnchor="middle" className="fill-muted text-[10px]">
                {i + 1}. {s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-xs text-muted">
        Working time (above the line) and waiting time (below, on a square-root scale) are drawn to
        their own scales. Green: adds value; blue: needed; red: waste.
      </figcaption>
    </figure>
  );
}
