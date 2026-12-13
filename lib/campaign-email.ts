/**
 * A campaign email: merge fields, simple formatting, the branded HTML layout and the plain-text
 * version. Pure functions, unit-tested, shared by the CRM's preview and the send-campaign Edge
 * Function (hence the .ts-free imports: this file imports nothing).
 *
 * The body is plain text with a few conventions people already know from email:
 *   a blank line starts a new paragraph; lines starting "- " make a bulleted list;
 *   **bold**; [link text](https://example.com); a bare https:// address becomes a link.
 * Merge fields: {{first_name}}, {{last_name}}, {{full_name}}, {{company}}.
 *
 * Inline styles are right here: email clients ignore stylesheets, and the CRM's CSP doesn't apply.
 */

export const MERGE_FIELDS = ['first_name', 'last_name', 'full_name', 'company'] as const;
export type MergeField = (typeof MERGE_FIELDS)[number];
export type Recipient = { first_name: string; last_name: string; organisation: string | null };

const MERGE = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Merge fields in the text that we don't know, so the form can refuse them before sending. */
export function unknownMergeFields(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(MERGE))
    if (!(MERGE_FIELDS as readonly string[]).includes(m[1]!)) out.add(m[0]);
  return [...out];
}

/** Fills in merge fields. {{company}} with no organisation becomes "your business". */
export function merge(text: string, r: Recipient): string {
  const values: Record<MergeField, string> = {
    first_name: r.first_name,
    last_name: r.last_name,
    full_name: `${r.first_name} ${r.last_name}`,
    company: r.organisation ?? 'your business',
  };
  return text.replace(MERGE, (whole, key: string) =>
    Object.hasOwn(values, key) ? values[key as MergeField] : whole,
  );
}

export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const LINK = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]{1,1000})\)/g;
const BARE_URL = /(^|[\s(])(https?:\/\/[^\s<>()]{1,1000}[^\s<>().,;:!?'"])/g;
const BOLD = /\*\*([^*\n]{1,300})\*\*/g;

// Brand colours for email (CSS variables don't work in email clients). These match the light
// theme tokens in app/globals.css.
const INK = '#2b3238';
const MUTED = '#5b636b';
const LINE = '#e3e0d9';
const NETWORK = '#1565b8';

type Styles = { p: string; ul: string; li: string; a: string };
const EMAIL_STYLES: Styles = {
  p: ' style="margin:0 0 16px"',
  ul: ' style="margin:0 0 16px;padding-left:22px"',
  li: ' style="margin:0 0 6px"',
  a: ` style="color:${NETWORK};text-decoration:underline"`,
};
// For the CRM's own preview, which styles the body with its stylesheet (its CSP blocks inline styles).
const NO_STYLES: Styles = { p: '', ul: '', li: '', a: '' };

/** One line of body text as HTML: escaped first, then links and bold. */
function inlineHtml(line: string, st: Styles): string {
  const parts: string[] = [];
  let last = 0;
  // Markdown-style links first, so their URLs aren't linked twice.
  for (const m of line.matchAll(LINK)) {
    parts.push(bareLinks(line.slice(last, m.index), st));
    parts.push(`<a href="${esc(m[2]!)}"${st.a}>${bold(esc(m[1]!))}</a>`);
    last = m.index! + m[0].length;
  }
  parts.push(bareLinks(line.slice(last), st));
  return parts.join('');
}
const bold = (html: string) => html.replace(BOLD, '<strong>$1</strong>');
function bareLinks(text: string, st: Styles): string {
  return bold(
    esc(text).replace(
      BARE_URL,
      (_w, pre: string, url: string) => `${pre}<a href="${url}"${st.a}>${url}</a>`,
    ),
  );
}

type Block = { kind: 'p'; lines: string[] } | { kind: 'ul'; items: string[] };

function blocks(body: string): Block[] {
  const out: Block[] = [];
  for (const chunk of body.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lines = chunk.split('\n').filter((l) => l.trim() !== '');
    if (!lines.length) continue;
    let para: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (para.length) out.push({ kind: 'p', lines: para });
      if (list.length) out.push({ kind: 'ul', items: list });
      para = [];
      list = [];
    };
    for (const l of lines) {
      const item = /^\s*[-*•]\s+(.*)$/.exec(l);
      if (item) {
        if (para.length) flush();
        list.push(item[1]!);
      } else {
        if (list.length) flush();
        para.push(l.trim());
      }
    }
    flush();
  }
  return out;
}

/** The body as HTML paragraphs and lists (with inline styles for email, unless styled is false). */
export function bodyHtml(body: string, styled = true): string {
  const st = styled ? EMAIL_STYLES : NO_STYLES;
  return blocks(body)
    .map((b) =>
      b.kind === 'p'
        ? `<p${st.p}>${b.lines.map((l) => inlineHtml(l, st)).join('<br>')}</p>`
        : `<ul${st.ul}>${b.items.map((i) => `<li${st.li}>${inlineHtml(i, st)}</li>`).join('')}</ul>`,
    )
    .join('\n');
}

/** The body as plain text: links become "text (address)", bold marks are dropped. */
export function bodyText(body: string): string {
  return blocks(body)
    .map((b) =>
      b.kind === 'p'
        ? b.lines.map(plainInline).join('\n')
        : b.items.map((i) => `- ${plainInline(i)}`).join('\n'),
    )
    .join('\n\n');
}
const plainInline = (l: string) =>
  l.replace(LINK, (_w, text: string, url: string) => `${text} (${url})`).replace(BOLD, '$1');

export type CampaignEmailInput = {
  subject: string;
  preheader: string | null;
  body: string;
  recipient: Recipient;
  footerText: string;
  unsubscribeUrl: string;
  /** Absolute address of the supplied light logo (PNG); omitted in tests and previews offline. */
  logoUrl?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

/** The finished email for one person. */
export function renderCampaignEmail(input: CampaignEmailInput): RenderedEmail {
  const r = input.recipient;
  const subject = merge(input.subject, r).replace(/[\r\n]+/g, ' ');
  const body = merge(input.body, r);
  const preheader = input.preheader ? merge(input.preheader, r) : '';
  const footer = input.footerText.trim();

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#fbfaf7;font-family:Montserrat,Arial,Helvetica,sans-serif;color:${INK}">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbfaf7">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:12px">
${
  input.logoUrl
    ? `<tr><td align="center" style="padding:24px 32px 0"><img src="${esc(input.logoUrl)}" width="280" alt="IronBridge Applied Solutions" style="display:block;width:280px;max-width:100%;height:auto;border:0"></td></tr>`
    : ''
}
<tr><td style="padding:24px 32px 8px;font-size:16px;line-height:1.6">
${bodyHtml(body)}
</td></tr>
<tr><td style="padding:16px 32px 28px;border-top:1px solid ${LINE};font-size:12px;line-height:1.5;color:${MUTED}">
${footer ? `<p style="margin:0 0 8px">${footer.split(/\r?\n/).map(esc).join('<br>')}</p>` : ''}
<p style="margin:0">You can reply to this email to reach us. Don't want these emails? <a href="${esc(input.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline">Unsubscribe</a>.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    bodyText(body),
    '',
    '--',
    footer,
    '',
    "You can reply to this email to reach us. Don't want these emails? Unsubscribe:",
    input.unsubscribeUrl,
  ]
    .filter((l, i, all) => !(l === '' && all[i - 1] === ''))
    .join('\n');

  return { subject, html, text };
}

/** Where a person's unsubscribe link and reply address point, from the message token. */
export const unsubscribeUrl = (crmUrl: string, token: string) =>
  `${crmUrl.replace(/\/$/, '')}/unsubscribe/${token}`;
export const oneClickUnsubscribeUrl = (crmUrl: string, token: string) =>
  `${unsubscribeUrl(crmUrl, token)}/one-click`;
export const replyAddress = (replyDomain: string, token: string) => `r-${token}@${replyDomain}`;

/** The token from a reply address, if the address is one of ours. */
export function tokenFromReplyAddress(address: string, replyDomain?: string): string | null {
  const m = /(?:^|<|\s)r-([0-9a-f]{48})@([^>\s]+)>?\s*$/i.exec(address.trim());
  if (!m) return null;
  if (replyDomain && m[2]!.toLowerCase() !== replyDomain.toLowerCase()) return null;
  return m[1]!.toLowerCase();
}

/** "Name <address>" with the name made safe for an email header. */
export function fromHeader(name: string, email: string): string {
  const clean = name.replace(/["\\<>\r\n]/g, '').trim();
  return clean ? `"${clean}" <${email}>` : email;
}
