/**
 * The morning digest as an email (HTML and plain text). Pure, unit-tested, shared with the
 * morning-digest Edge Function. Inline styles: email clients ignore stylesheets.
 */
import { formatPlainDate } from './time.ts';
import type { Digest } from './morning-digest.ts';

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const base = (url: string) => url.replace(/\/$/, '');
const RAG_COLOUR = { red: '#a5291a', amber: '#b26a00', green: '#1f7a4d' } as const;
const RAG_WORD = { red: 'Act now', amber: 'Busy', green: 'Clear' } as const;

export function digestSubject(d: Digest): string {
  return `Morning digest, ${formatPlainDate(d.today)}: ${d.headline}`;
}

export function digestText(d: Digest, hqUrl: string): string {
  const out = [`Rivet's morning digest for ${formatPlainDate(d.today)}`, d.headline, ''];
  for (const s of d.sections) {
    out.push(s.title.toUpperCase());
    if (s.lines.length === 0) out.push(`  ${s.empty}`);
    for (const l of s.lines)
      out.push(`  - ${l.text}${l.link && hqUrl ? ` ${base(hqUrl)}${l.link}` : ''}`);
    out.push('');
  }
  if (d.rivetPrompt && hqUrl)
    out.push(
      `Ask Rivet to draft the chasers: ${base(hqUrl)}/ask?q=${encodeURIComponent(d.rivetPrompt)}`,
    );
  if (hqUrl) out.push(`Open HQ: ${base(hqUrl)}/home`);
  out.push('', 'Switch this email off in HQ: Settings, Alerts, email and working days.');
  return out.join('\n');
}

export function digestHtml(d: Digest, hqUrl: string): string {
  const link = (path: string, text: string) =>
    hqUrl ? `<a href="${esc(base(hqUrl) + path)}" style="color:#1565c0">${text}</a>` : text;
  const sections = d.sections
    .map((s) => {
      const items = s.lines.length
        ? `<ul style="margin:4px 0 0;padding-left:20px">${s.lines
            .map(
              (l) =>
                `<li style="margin:4px 0${l.late ? ';color:#a5291a' : ''}">${l.link ? link(l.link, esc(l.text)) : esc(l.text)}</li>`,
            )
            .join('')}</ul>`
        : `<p style="margin:4px 0 0;color:#666">${esc(s.empty)}</p>`;
      return `<h2 style="font-size:16px;margin:20px 0 0">${esc(s.title)}</h2>${items}`;
    })
    .join('');
  const ask =
    d.rivetPrompt && hqUrl
      ? `<p style="margin:24px 0"><a href="${esc(`${base(hqUrl)}/ask?q=${encodeURIComponent(d.rivetPrompt)}`)}" style="background:#1565c0;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">Ask Rivet to draft the chasers</a></p>`
      : '';
  return `<!doctype html><html><body style="font-family:Montserrat,Arial,sans-serif;color:#1d1d1f;max-width:640px;margin:0 auto;padding:16px">
<p style="margin:0;color:#666">Rivet's morning digest · ${esc(formatPlainDate(d.today))}</p>
<h1 style="font-size:20px;margin:4px 0 8px">${esc(d.headline)}</h1>
<p style="margin:0"><span style="display:inline-block;padding:2px 10px;border-radius:999px;border:1px solid ${RAG_COLOUR[d.rag]};color:${RAG_COLOUR[d.rag]};font-weight:600;font-size:13px">${RAG_WORD[d.rag]}</span></p>
${sections}
${ask}
<p style="margin-top:24px;font-size:12px;color:#666">${link('/home', 'Open IronBridge HQ')} · Switch this email off in Settings, Alerts, email and working days.</p>
</body></html>`;
}
