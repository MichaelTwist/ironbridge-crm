'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import { dragProgrammeTask } from '@/app/(app)/engagements/[id]/programme/actions';
import { dragResult } from '@/lib/gantt';

/**
 * Wraps the server-drawn Gantt chart so bars can be dragged. Drag a bar to move it (it will not
 * start before the work it follows); drag its right-hand end to change how long it takes. A plain
 * click still opens the task. The task form remains the keyboard-friendly way to make the same
 * changes. Only SVG attributes are changed while dragging, to stay inside the strict CSP.
 */
export function GanttDrag({
  children,
  enabled,
  engagementId,
  dayPx,
  nonWorking,
}: {
  children: ReactNode;
  enabled: boolean;
  engagementId: string;
  dayPx: number;
  nonWorking: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const drag = useRef<{
    el: SVGElement;
    kind: 'move' | 'resize';
    x0: number;
    moved: boolean;
    bar: SVGRectElement | null;
    width: number;
  } | null>(null);
  const suppressClick = useRef(false);

  const days = (dx: number) => Math.round(dx / dayPx);

  function onPointerDown(e: React.PointerEvent) {
    if (!enabled || pending || e.button !== 0) return;
    const target = e.target as Element;
    const el = target.closest<SVGElement>('[data-drag-id]');
    if (!el) return;
    const bar = el.querySelector<SVGRectElement>('[data-bar]');
    drag.current = {
      el,
      kind: target.closest('[data-handle="resize"]') ? 'resize' : 'move',
      x0: e.clientX,
      moved: false,
      bar,
      width: bar ? Number(bar.getAttribute('width')) : 0,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < 4) return;
    d.moved = true;
    const snapped = days(dx) * dayPx;
    if (d.kind === 'move') d.el.setAttribute('transform', `translate(${snapped},0)`);
    else if (d.bar) d.bar.setAttribute('width', String(Math.max(dayPx, d.width + snapped)));
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return;
    suppressClick.current = true;
    const delta = days(e.clientX - d.x0);
    const reset = () => {
      d.el.removeAttribute('transform');
      if (d.bar) d.bar.setAttribute('width', String(d.width));
    };
    if (delta === 0) return reset();
    const change = dragResult(
      d.kind,
      { start: d.el.dataset.start!, finish: d.el.dataset.finish! },
      delta,
      nonWorking,
    );
    start(async () => {
      const result = await dragProgrammeTask({
        engagementId,
        taskId: d.el.dataset.dragId!,
        ...change,
      });
      setMessage(result.error ?? null);
      router.refresh();
      // The refreshed chart redraws the bar; reset in case nothing changed.
      reset();
    });
  }

  function onClickCapture(e: React.MouseEvent) {
    if (suppressClick.current) {
      suppressClick.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <div>
      <div
        className={`touch-pan-y overflow-x-auto rounded-panel border border-line bg-surface ${
          pending ? 'opacity-70' : ''
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={onClickCapture}
        aria-busy={pending}
      >
        {children}
      </div>
      {enabled && (
        <p className="mt-2 text-sm text-muted" role="status">
          {pending
            ? 'Re-planning…'
            : (message ??
              'Drag a bar to move it, or drag its right-hand end to change its length. A task cannot start before the work it follows.')}
        </p>
      )}
    </div>
  );
}
