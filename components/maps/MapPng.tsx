'use client';
import { useState } from 'react';
import { LAYOUT, layoutSwimlane, type Lane, type Step } from '@/lib/maps';
import { btn2Cls } from './kit';

const LOGO_W = 264; // the artwork has a little clear space, so its visible width stays over 240 px

function css(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'black';
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > width && cur) {
      out.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out.slice(0, 3);
}

/**
 * Draws the swimlane map onto a canvas, with the IronBridge logo at 240 px wide and Montserrat
 * text (REQ-114), and downloads it as a PNG. Laid out from the same steps as the screen drawing.
 */
export function DownloadPng({
  title,
  company,
  lanes,
  steps,
  file,
}: {
  title: string;
  company: string;
  lanes: Lane[];
  steps: Step[];
  file: string;
}) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await document.fonts.load('600 14px Montserrat');
      await document.fonts.load('400 12px Montserrat');
      const font = getComputedStyle(document.body).fontFamily || 'Montserrat';
      const L = LAYOUT;
      const { width, height, placed, arrows } = layoutSwimlane(lanes, steps);
      const logo = new Image();
      logo.src = '/brand/ironbridge-logo-light.png';
      await logo.decode();
      const logoH = Math.round((logo.naturalHeight / logo.naturalWidth) * LOGO_W);
      const top = logoH + 70;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(width + 40, LOGO_W + 400);
      canvas.height = top + height + 40;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(logo, 20, 20, LOGO_W, logoH);
      ctx.fillStyle = css('--color-charcoal');
      ctx.font = `600 18px ${font}`;
      ctx.fillText(title, 20, logoH + 45);
      ctx.font = `400 12px ${font}`;
      ctx.fillText(company, 20, logoH + 62);
      ctx.translate(20, top);
      lanes.forEach((l, i) => {
        ctx.fillStyle = i % 2 ? css('--color-stripe') : 'white';
        ctx.fillRect(0, i * L.laneHeight, width, L.laneHeight);
        ctx.strokeStyle = css('--color-line');
        ctx.strokeRect(0, i * L.laneHeight, width, L.laneHeight);
        ctx.fillStyle = css('--color-charcoal');
        ctx.font = `600 13px ${font}`;
        ctx.fillText(l.name, 10, i * L.laneHeight + L.laneHeight / 2);
      });
      const c = (p: (typeof placed)[number]) => ({
        x: p.x + L.boxW / 2,
        y: p.lane * L.laneHeight + L.laneHeight / 2,
      });
      ctx.lineWidth = 1.2;
      for (const a of arrows) {
        const f = c(a.from);
        const t = c(a.to);
        ctx.strokeStyle = a.back ? css('--color-iron') : css('--color-charcoal');
        ctx.setLineDash(a.back ? [5, 3] : []);
        ctx.beginPath();
        if (a.back) {
          const y = Math.min(f.y, t.y) - L.boxH / 2 - 12;
          ctx.moveTo(f.x, f.y - L.boxH / 2);
          ctx.lineTo(f.x, y);
          ctx.lineTo(t.x, y);
          ctx.lineTo(t.x, t.y - L.boxH / 2);
        } else {
          const x1 = f.x + L.boxW / 2;
          const x2 = t.x - L.boxW / 2;
          ctx.moveTo(x1, f.y);
          ctx.lineTo((x1 + x2) / 2, f.y);
          ctx.lineTo((x1 + x2) / 2, t.y);
          ctx.lineTo(x2, t.y);
        }
        ctx.stroke();
        if (a.label) {
          ctx.setLineDash([]);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.font = `400 11px ${font}`;
          ctx.fillText(
            a.label,
            (f.x + t.x) / 2 + 4,
            a.back ? Math.min(f.y, t.y) - L.boxH / 2 - 16 : (f.y + t.y) / 2 - 4,
          );
        }
      }
      ctx.setLineDash([]);
      for (const p of placed) {
        const s = p.step;
        ctx.fillStyle =
          s.value === 'adds'
            ? css('--color-ok-soft')
            : s.value === 'waste'
              ? css('--color-iron-soft')
              : 'white';
        ctx.strokeStyle =
          s.value === 'adds'
            ? css('--color-ok')
            : s.value === 'waste'
              ? css('--color-iron')
              : css('--color-link-line');
        ctx.beginPath();
        if (s.kind === 'decision') {
          ctx.moveTo(p.x + L.boxW / 2, p.y);
          ctx.lineTo(p.x + L.boxW, p.y + L.boxH / 2);
          ctx.lineTo(p.x + L.boxW / 2, p.y + L.boxH);
          ctx.lineTo(p.x, p.y + L.boxH / 2);
          ctx.closePath();
        } else {
          ctx.roundRect(
            p.x,
            p.y,
            L.boxW,
            L.boxH,
            s.kind === 'start' || s.kind === 'end' ? L.boxH / 2 : 8,
          );
        }
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = css('--color-charcoal');
        ctx.font = `400 11px ${font}`;
        ctx.textAlign = 'center';
        wrap(ctx, s.name, L.boxW - 10).forEach((line, k) =>
          ctx.fillText(line, p.x + L.boxW / 2, p.y + 26 + k * 12),
        );
        ctx.textAlign = 'start';
      }
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `${file}.png`;
      link.click();
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={go} disabled={busy} className={btn2Cls}>
      {busy ? 'Making the image…' : 'Download image (PNG)'}
    </button>
  );
}
