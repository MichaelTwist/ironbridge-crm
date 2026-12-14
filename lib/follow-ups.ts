/** Follow-ups due: quotes to chase and deal next steps, sorted into when. Pure, unit-tested. */
import { addDays } from './time';

export type FollowUp = {
  kind: 'quote' | 'deal';
  id: string;
  title: string;
  company: string | null;
  contactId: string | null;
  contactName: string | null;
  contactEmail: string | null;
  due: string;
  what: string;
  value: number;
  link: string;
};

export type FollowUpBuckets = { overdue: FollowUp[]; today: FollowUp[]; week: FollowUp[] };

/** Overdue (before today), today, and the rest of the next 7 days. Later ones are left out. */
export function bucketFollowUps(items: FollowUp[], today: string): FollowUpBuckets {
  const weekEnd = addDays(today, 7);
  const sorted = [...items].sort(
    (a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title),
  );
  return {
    overdue: sorted.filter((f) => f.due < today),
    today: sorted.filter((f) => f.due === today),
    week: sorted.filter((f) => f.due > today && f.due <= weekEnd),
  };
}

/** Red when anything is overdue, amber when something is due today, otherwise green. */
export function followUpRag(b: FollowUpBuckets): 'red' | 'amber' | 'green' {
  if (b.overdue.length > 0) return 'red';
  if (b.today.length > 0) return 'amber';
  return 'green';
}

/** What to ask Rivet so it drafts a chaser for each follow-up due by the end of today. */
export function rivetFollowUpPrompt(b: FollowUpBuckets): string {
  const n = b.overdue.length + b.today.length;
  return n === 0
    ? 'List my follow-ups due this week, then draft a short, friendly chaser email for each one that has a contact.'
    : `List my follow-ups that are overdue or due today (${n}), then draft a short, friendly chaser email for each one that has a contact.`;
}
