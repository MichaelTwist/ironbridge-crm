/**
 * Turning the assistant's reply into something safe to show. Pure functions, unit-tested.
 *
 * The reply is plain text with Markdown-style links, [label](/path). A link is kept only when
 * its path is a CRM record page AND the assistant actually saw that path in a tool result this
 * turn; anything else is shown as plain text. So a reply can't link outside the CRM, and can't
 * point at a record it made up. Nothing is ever rendered as HTML.
 */

export type Segment = { text: string } | { text: string; href: string };
export type Block =
  | { kind: 'paragraph'; segments: Segment[] }
  | { kind: 'list'; items: Segment[][] }
  | { kind: 'heading'; segments: Segment[] };

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const RECORD_PATH = new RegExp(
  `^/(?:(?:organisations|contacts|engagements|enquiries|diary|reports|books|pipeline)/${ID}` +
    `|engagements/${ID}/programme(?:/${ID})?|reports/this-week)$`,
  'i',
);

export const isRecordPath = (path: string) => RECORD_PATH.test(path);

/** Every record path in a tool result (the "link" and "..._link" fields). */
export function pathsIn(text: string): Set<string> {
  const found = new Set<string>();
  for (const m of text.matchAll(/"(?:[a-z]+_)?link":"([^"]+)"/g)) {
    if (isRecordPath(m[1]!)) found.add(m[1]!.toLowerCase());
  }
  return found;
}

const LINK = /\[([^\]\n]{1,200})\]\(([^)\s]{1,300})\)/g;

/** One line of text, with permitted links kept and everything else plain. */
export function segments(line: string, seen: Set<string>): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of line.matchAll(LINK)) {
    const [whole, label, href] = m as unknown as [string, string, string];
    const at = m.index ?? 0;
    if (at > last) out.push({ text: line.slice(last, at) });
    const clean = label.replace(/\*\*/g, '');
    if (isRecordPath(href) && seen.has(href.toLowerCase())) out.push({ text: clean, href });
    else out.push({ text: clean });
    last = at + whole.length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  // Bold markers are dropped rather than rendered.
  return out
    .map((s) => ({ ...s, text: s.text.replace(/\*\*/g, '') }))
    .filter((s) => s.text.length > 0);
}

/** The reply as paragraphs, bullet lists and small headings. */
export function toBlocks(reply: string, seen: Set<string>): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: Segment[][] | null = null;
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'paragraph', segments: segments(para.join(' '), seen) });
    para = [];
  };
  const flushList = () => {
    if (list?.length) blocks.push({ kind: 'list', items: list });
    list = null;
  };
  for (const raw of reply.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    const bullet = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (!line) {
      flushPara();
      flushList();
    } else if (bullet) {
      flushPara();
      (list ??= []).push(segments(bullet[1]!, seen));
    } else if (heading) {
      flushPara();
      flushList();
      blocks.push({ kind: 'heading', segments: segments(heading[1]!, seen) });
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}
