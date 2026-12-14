import { describe, expect, it } from 'vitest';
import { buildDigest, type DigestInput } from './morning-digest';
import { digestHtml, digestSubject, digestText } from './morning-digest-email';

const empty: DigestInput = {
  today: '2027-01-11',
  diary: [],
  lateTasks: [],
  followUps: [],
  overdueInvoices: [],
  newEnquiries: 0,
};
const fu = (due: string, title: string) => ({
  title,
  company: 'Example Ltd',
  contactName: 'Alex Example',
  due,
  what: 'Chase the quote',
  value: 1200,
  link: '/books/q1',
});

describe('buildDigest', () => {
  it('says when the day is clear', () => {
    const d = buildDigest(empty);
    expect(d.headline).toBe('A clear day: nothing due');
    expect(d.rag).toBe('green');
    expect(d.rivetPrompt).toBeNull();
    expect(d.sections.map((s) => s.key)).toEqual(['diary', 'chase', 'invoices', 'late']);
  });
  it('lists follow-ups due by today and mentions later ones', () => {
    const d = buildDigest({
      ...empty,
      followUps: [
        fu('2027-01-11', 'Today one'),
        fu('2027-01-08', 'Late one'),
        fu('2027-01-14', 'Later'),
      ],
    });
    const chase = d.sections.find((s) => s.key === 'chase')!;
    expect(chase.lines.map((l) => l.late)).toEqual([true, false]);
    expect(chase.lines[0]!.text).toContain('Late one');
    expect(d.rag).toBe('red');
    expect(d.rivetPrompt).toContain('(2)');
    expect(
      buildDigest({ ...empty, followUps: [fu('2027-01-14', 'Later')] }).sections[1]!.empty,
    ).toBe('None due today. 1 follow-up later this week.');
  });
  it('totals overdue invoices in the headline and adds new enquiries', () => {
    const d = buildDigest({
      ...empty,
      diary: [
        { title: 'Call', starts_at: '2027-01-11T10:00:00Z', all_day: false, kind: 'meeting' },
      ],
      overdueInvoices: [
        { id: 'i1', ref: 'INV-1', company: 'Example Ltd', total: 100.1, due_date: '2027-01-01' },
        { id: 'i2', ref: 'INV-2', company: null, total: 0.2, due_date: '2026-12-01' },
      ],
      newEnquiries: 1,
    });
    expect(d.headline).toBe('1 diary item, £100.30 overdue, 1 new enquiry');
    expect(d.sections.find((s) => s.key === 'invoices')!.lines[0]!.text).toContain('INV-2');
    expect(d.sections.at(-1)!.key).toBe('enquiries');
  });
  it('amber when only follow-ups due today', () => {
    expect(buildDigest({ ...empty, followUps: [fu('2027-01-11', 'T')] }).rag).toBe('amber');
  });
});

describe('digest email', () => {
  const d = buildDigest({ ...empty, followUps: [fu('2027-01-11', 'Q <1>')] });
  it('escapes and links into HQ', () => {
    const html = digestHtml(d, 'https://hq.example.com/');
    expect(html).toContain('Q &lt;1&gt;');
    expect(html).toContain('https://hq.example.com/books/q1');
    expect(html).toContain('/ask?q=');
    expect(digestText(d, 'https://hq.example.com')).toContain('https://hq.example.com/books/q1');
    expect(digestSubject(d)).toContain('1 follow-up');
  });
});
