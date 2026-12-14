/**
 * Loading a marketing plan from a CSV file (the format agreed with the marketing workstream).
 * Header row, then one activity per row, columns:
 *   ref, workstream, title, kind, channel, start, due, owner, status, depends_on, notes, link
 * Column order doesn't matter and headers are matched without regard to case or spaces. Loading
 * the same file again updates rows with the same ref. Pure functions, unit-tested.
 */

export const ITEM_KINDS = ['task', 'content', 'campaign', 'event', 'milestone', 'build'] as const;
export const ITEM_CHANNELS = [
  'website',
  'linkedin',
  'email',
  'events',
  'pr',
  'partners',
  'print',
  'other',
] as const;
export const ITEM_STATUSES = ['planned', 'in_progress', 'done', 'blocked', 'dropped'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export type ItemChannel = (typeof ITEM_CHANNELS)[number];
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const CSV_COLUMNS = [
  'ref',
  'workstream',
  'title',
  'kind',
  'channel',
  'start',
  'due',
  'owner',
  'status',
  'depends_on',
  'notes',
  'link',
] as const;

/** Parses CSV text (RFC 4180: quoted fields, doubled quotes, line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

export type PlanRow = {
  ref: string;
  workstream: string | null;
  title: string;
  kind: ItemKind;
  channel: ItemChannel | null;
  start_on: string | null;
  due_on: string | null;
  owner: string | null;
  status: ItemStatus;
  /** False when the status column was blank: a re-import then keeps the CRM's own status. */
  statusGiven: boolean;
  depends_on: string[];
  notes: string | null;
  link_url: string | null;
};

export type PlanParse = { rows: PlanRow[]; errors: string[] };

const REF = /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/;
const blank = (v: string | undefined) => (v ?? '').trim();
const orNull = (v: string) => (v === '' ? null : v);
const keyOf = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

/** A real calendar date in YYYY-MM-DD (UK dates like 13/01/2027 are accepted too). */
export function isoDate(v: string): string | null | undefined {
  const s = v.trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else {
    match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (!match) return undefined;
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return undefined;
  return date.toISOString().slice(0, 10);
}

/** Checks every row and says exactly what's wrong, by row number as a spreadsheet shows it. */
export function parsePlanCsv(text: string): PlanParse {
  const table = parseCsv(text);
  const errors: string[] = [];
  if (table.length < 2)
    return { rows: [], errors: ['The file needs a header row and at least one activity.'] };
  const header = table[0]!.map(keyOf);
  for (const required of ['ref', 'title'])
    if (!header.includes(required)) errors.push(`The header row has no "${required}" column.`);
  if (errors.length) return { rows: [], errors };
  const col = (r: string[], name: string) => {
    const i = header.indexOf(name);
    return i < 0 ? '' : blank(r[i]);
  };

  const rows: PlanRow[] = [];
  const seen = new Set<string>();
  table.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const problems: string[] = [];
    const ref = col(r, 'ref');
    if (!REF.test(ref)) problems.push('ref must be letters, numbers, dots or dashes (up to 30)');
    else if (seen.has(ref.toLowerCase())) problems.push(`ref ${ref} appears twice`);
    const title = col(r, 'title');
    if (!title || title.length > 200) problems.push('title is required (up to 200 characters)');
    const kind = (col(r, 'kind').toLowerCase() || 'task') as ItemKind;
    if (!ITEM_KINDS.includes(kind)) problems.push(`kind must be one of ${ITEM_KINDS.join(', ')}`);
    const channel = orNull(col(r, 'channel').toLowerCase()) as ItemChannel | null;
    if (channel && !ITEM_CHANNELS.includes(channel))
      problems.push(`channel must be one of ${ITEM_CHANNELS.join(', ')} or blank`);
    const status = (col(r, 'status').toLowerCase().replace(/\s+/g, '_') || 'planned') as ItemStatus;
    if (!ITEM_STATUSES.includes(status))
      problems.push(`status must be one of ${ITEM_STATUSES.join(', ')} or blank`);
    const start = isoDate(col(r, 'start'));
    const due = isoDate(col(r, 'due'));
    if (start === undefined) problems.push('start must be a date like 2027-01-13');
    if (due === undefined) problems.push('due must be a date like 2027-01-13');
    if (start && due && due < start) problems.push('due is before start');
    const workstream = orNull(col(r, 'workstream'));
    if (workstream && workstream.length > 60) problems.push('workstream is over 60 characters');
    const owner = orNull(col(r, 'owner'));
    if (owner && owner.length > 100) problems.push('owner is over 100 characters');
    const notes = orNull(col(r, 'notes'));
    if (notes && notes.length > 2000) problems.push('notes are over 2,000 characters');
    const link = orNull(col(r, 'link'));
    if (link && (!/^https:\/\/\S+$/.test(link) || link.length > 500))
      problems.push('link must be an https:// address');
    const depends = col(r, 'depends_on')
      .split(/[;,\s]+/)
      .filter(Boolean);
    if (depends.length > 20) problems.push('depends_on has more than 20 refs');

    if (problems.length) {
      errors.push(`Row ${line}${ref ? ` (${ref})` : ''}: ${problems.join('; ')}.`);
      return;
    }
    seen.add(ref.toLowerCase());
    rows.push({
      ref,
      workstream,
      title,
      kind,
      channel,
      start_on: start ?? null,
      due_on: due ?? null,
      owner,
      status,
      statusGiven: col(r, 'status') !== '',
      depends_on: depends,
      notes,
      link_url: link,
    });
  });

  const refs = new Set(rows.map((r) => r.ref.toLowerCase()));
  for (const r of rows)
    for (const d of r.depends_on)
      if (!refs.has(d.toLowerCase()))
        errors.push(`${r.ref} depends on ${d}, which isn't in the file.`);
  return { rows, errors };
}

/** Matches an owner's name to a CRM user (whole name or first name, any case). */
export function matchOwner(
  name: string | null,
  users: { id: string; display_name: string }[],
): string | null {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  const exact = users.filter((u) => u.display_name.trim().toLowerCase() === n);
  if (exact.length === 1) return exact[0]!.id;
  const first = users.filter((u) => u.display_name.trim().toLowerCase().split(/\s+/)[0] === n);
  return first.length === 1 ? first[0]!.id : null;
}

export type ScheduleItem = {
  status: string;
  due_on: string | null;
  start_on: string | null;
};

/** Late: not done or dropped, and the due date has passed. */
export const isLate = (i: ScheduleItem, today: string) =>
  !!i.due_on && i.due_on < today && i.status !== 'done' && i.status !== 'dropped';

/** Progress of a plan: how many are done out of those not dropped, and how many are late. */
export function planProgress(items: ScheduleItem[], today: string) {
  const live = items.filter((i) => i.status !== 'dropped');
  const done = live.filter((i) => i.status === 'done').length;
  return {
    total: live.length,
    done,
    late: live.filter((i) => isLate(i, today)).length,
    blocked: live.filter((i) => i.status === 'blocked').length,
    percent: live.length ? Math.round((done / live.length) * 100) : 0,
  };
}
