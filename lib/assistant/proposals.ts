/**
 * What the assistant may propose, and how a proposal is described. Pure functions, unit-tested.
 *
 * The assistant never changes anything itself. It can propose moving or cancelling a diary
 * entry (which happens only when the person presses Confirm) and draft an email (which the CRM
 * never sends: the person opens it in their own email app). The one-line summary a person
 * confirms is written here from the database values, not by the model, so it can't be misleading.
 */
import { formatDate, formatTime } from '@/lib/time';

export type ProposalKind = 'move_diary' | 'cancel_diary' | 'email_draft';
export type ProposalStatus = 'proposed' | 'applied' | 'dismissed' | 'drafted';

export type DiarySnapshot = {
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  updated_at: string;
};

export type EmailDraft = { to_name: string; to_email: string; subject: string; body: string };

/** A proposal made during one answer, before it is saved. */
export type Proposal = {
  ref: string;
  kind: ProposalKind;
  summary: string;
  reason: string | null;
  diary_entry_id: string | null;
  contact_id: string | null;
  before: DiarySnapshot | null;
  after: { starts_at: string; ends_at: string | null } | null;
  email: EmailDraft | null;
};

/** Most proposals one answer may make (clearing a busy day, plus an email for each meeting). */
export const MAX_PROPOSALS = 24;

/** "Mon, 14 Dec 2026 at 10:00", or just the date for an all-day entry. */
export function when(iso: string, allDay = false): string {
  return allDay ? formatDate(iso) : `${formatDate(iso)} at ${formatTime(iso)}`;
}

export function moveSummary(before: DiarySnapshot, startsAt: string, endsAt: string | null) {
  const end = endsAt ? `–${formatTime(endsAt)}` : '';
  return `Move “${before.title}” from ${when(before.starts_at, before.all_day)} to ${when(startsAt, before.all_day)}${before.all_day ? '' : end}`;
}

export function cancelSummary(before: DiarySnapshot) {
  return `Cancel “${before.title}” on ${when(before.starts_at, before.all_day)} (removes it from the diary)`;
}

export function emailSummary(draft: EmailDraft) {
  return `Email draft to ${draft.to_name}: “${draft.subject}”`;
}

/**
 * The new end time for a move: the one given, or the same length as before, or none.
 * Returns null for the end when the entry had none and none was given.
 */
export function movedEnd(before: DiarySnapshot, startsAt: string, givenEnd: string | null) {
  if (givenEnd) return givenEnd;
  if (!before.ends_at) return null;
  const length = Date.parse(before.ends_at) - Date.parse(before.starts_at);
  return new Date(Date.parse(startsAt) + length).toISOString();
}

/** True when two diary slots overlap. An entry with no end counts as 30 minutes long. */
export function overlaps(
  a: { starts_at: string; ends_at: string | null },
  b: { starts_at: string; ends_at: string | null },
) {
  const span = (s: { starts_at: string; ends_at: string | null }) => {
    const start = Date.parse(s.starts_at);
    const end = s.ends_at ? Date.parse(s.ends_at) : start + 30 * 60_000;
    return [start, Math.max(end, start + 1)] as const;
  };
  const [as, ae] = span(a);
  const [bs, be] = span(b);
  return as < be && bs < ae;
}

// Plain addresses only: nothing that could add recipients or headers to a mailto: link.
const EMAIL = /^[^\s@<>()[\]\\,;:"?&=%/#]+@[^\s@<>()[\]\\,;:"?&=%/#]+\.[^\s@<>()[\]\\,;:"?&=%/#]+$/;
export const isPlainEmail = (v: string) => EMAIL.test(v) && v.length <= 254;

/**
 * A mailto: link that opens the draft in the person's own email app, ready for them to check
 * and send. Line breaks are sent as CRLF, as the mailto standard (RFC 6068) asks.
 */
export function mailtoHref(draft: EmailDraft): string | null {
  if (!isPlainEmail(draft.to_email)) return null;
  const enc = (s: string) => encodeURIComponent(s.replace(/\r?\n/g, '\r\n'));
  return `mailto:${draft.to_email}?subject=${enc(draft.subject)}&body=${enc(draft.body)}`;
}

/**
 * A new message in Outlook on the web (Microsoft 365), filled in and ready to check and send. The
 * address, subject and body travel in the link; nothing is sent until the person presses Send.
 */
export function outlookHref(draft: EmailDraft): string | null {
  if (!isPlainEmail(draft.to_email)) return null;
  const q = new URLSearchParams({ to: draft.to_email, subject: draft.subject, body: draft.body });
  return `https://outlook.office.com/mail/deeplink/compose?${q.toString().replace(/\+/g, '%20')}`;
}

export const STATUS_LABEL: Record<ProposalStatus, string> = {
  proposed: 'Waiting for you',
  applied: 'Done',
  dismissed: 'Dismissed',
  drafted: 'Draft',
};

/**
 * How earlier proposals are described to the model in the next turn of the conversation, so it
 * knows what was confirmed, dismissed or is still waiting.
 */
export function historyNote(
  actions: { kind: ProposalKind; summary: string; status: ProposalStatus }[],
): string {
  if (actions.length === 0) return '';
  const word: Record<ProposalStatus, string> = {
    proposed: 'not confirmed yet',
    applied: 'confirmed and done',
    dismissed: 'dismissed by the person',
    drafted: 'draft shown to the person (the CRM does not send email)',
  };
  return (
    '\n\n[What happened to the changes and drafts from this reply: ' +
    actions.map((a) => `${a.summary} (${word[a.status]})`).join('; ') +
    ']'
  );
}
