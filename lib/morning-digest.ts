/**
 * Rivet's morning digest: what needs Mike today, in one place. Built from plain rows so the same
 * code serves the Home page and the 7am email (the morning-digest Edge Function, hence the .ts
 * import extensions). Pure, unit-tested. It only reads and summarises; nothing is sent to anyone
 * but the alert address, and no AI is involved in building it.
 */
import { addDays, formatPlainDate, formatTime, londonDate } from './time.ts';

export type DigestDiary = { title: string; starts_at: string; all_day: boolean; kind: string };
export type DigestLate = { title: string; starts_at: string };
export type DigestFollowUp = {
  title: string;
  company: string | null;
  contactName: string | null;
  due: string;
  what: string;
  value: number;
  link: string;
};
export type DigestInvoice = {
  id: string;
  ref: string | null;
  company: string | null;
  total: number;
  due_date: string;
};

export type DigestInput = {
  today: string;
  diary: DigestDiary[];
  lateTasks: DigestLate[];
  followUps: DigestFollowUp[];
  overdueInvoices: DigestInvoice[];
  newEnquiries: number;
};

export type DigestLine = { text: string; link?: string; late?: boolean };
export type DigestSection = { key: string; title: string; lines: DigestLine[]; empty: string };
export type Digest = {
  today: string;
  headline: string;
  rag: 'red' | 'amber' | 'green';
  counts: { meetings: number; chase: number; overdueInvoices: number; lateTasks: number };
  sections: DigestSection[];
  /** What to ask Rivet so it drafts the chasers, or null when there is nothing to chase. */
  rivetPrompt: string | null;
};

const gbp = (n: number) =>
  `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildDigest(input: DigestInput): Digest {
  const { today } = input;
  const diary = [...input.diary].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const chase = input.followUps
    .filter((f) => f.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due));
  const comingUp = input.followUps.filter((f) => f.due > today && f.due <= addDays(today, 7));
  const invoices = [...input.overdueInvoices].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const owed = invoices.reduce((s, i) => s + Math.round(i.total * 100), 0) / 100;

  const sections: DigestSection[] = [
    {
      key: 'diary',
      title: 'Today',
      empty: 'Nothing in the diary today.',
      lines: diary.map((d) => ({
        text: `${d.all_day ? 'All day' : formatTime(d.starts_at)}: ${d.title}`,
      })),
    },
    {
      key: 'chase',
      title: 'Follow-ups to do',
      empty: comingUp.length
        ? `None due today. ${plural(comingUp.length, 'follow-up')} later this week.`
        : 'None due.',
      lines: chase.map((f) => ({
        text: `${f.what}: ${f.title}${f.company ? `, ${f.company}` : ''}${
          f.contactName ? ` (${f.contactName})` : ''
        }${f.due < today ? `, due ${formatPlainDate(f.due)}` : ''}${f.value ? `, ${gbp(f.value)}` : ''}`,
        link: f.link,
        late: f.due < today,
      })),
    },
    {
      key: 'invoices',
      title: 'Overdue invoices',
      empty: 'Nothing overdue.',
      lines: invoices.map((i) => ({
        text: `${i.ref ?? 'Invoice'}${i.company ? `, ${i.company}` : ''}: ${gbp(i.total)}, due ${formatPlainDate(i.due_date)}`,
        link: `/books/${i.id}`,
        late: true,
      })),
    },
    {
      key: 'late',
      title: 'Late tasks and deadlines',
      empty: 'Nothing late.',
      lines: input.lateTasks.map((t) => ({
        text: `${t.title} (was due ${formatPlainDate(londonDate(t.starts_at))})`,
        link: '/diary',
        late: true,
      })),
    },
  ];

  const bits: string[] = [];
  if (diary.length) bits.push(plural(diary.length, 'diary item'));
  if (chase.length) bits.push(plural(chase.length, 'follow-up'));
  if (invoices.length) bits.push(`${gbp(owed)} overdue`);
  if (input.lateTasks.length) bits.push(plural(input.lateTasks.length, 'late task'));
  if (input.newEnquiries) bits.push(plural(input.newEnquiries, 'new enquiry', 'new enquiries'));
  const headline = bits.length ? bits.join(', ') : 'A clear day: nothing due';

  const lateChase = chase.some((f) => f.due < today);
  const rag =
    invoices.length || lateChase || input.lateTasks.length
      ? 'red'
      : chase.length || input.newEnquiries
        ? 'amber'
        : 'green';

  return {
    today,
    headline,
    rag,
    counts: {
      meetings: diary.length,
      chase: chase.length,
      overdueInvoices: invoices.length,
      lateTasks: input.lateTasks.length,
    },
    sections:
      input.newEnquiries > 0
        ? [
            ...sections,
            {
              key: 'enquiries',
              title: 'New enquiries',
              empty: '',
              lines: [
                {
                  text: `${plural(input.newEnquiries, 'website enquiry', 'website enquiries')} waiting for a reply`,
                  link: '/enquiries',
                },
              ],
            },
          ]
        : sections,
    rivetPrompt: chase.length
      ? `List my follow-ups that are overdue or due today (${chase.length}), then draft a short, friendly chaser email for each one that has a contact.`
      : null,
  };
}
