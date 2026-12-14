import { describe, expect, it } from 'vitest';
import { bucketFollowUps, followUpRag, rivetFollowUpPrompt, type FollowUp } from './follow-ups';

const f = (id: string, due: string): FollowUp => ({
  kind: 'quote',
  id,
  title: id,
  company: null,
  contactId: null,
  contactName: null,
  contactEmail: null,
  due,
  what: 'Chase',
  value: 0,
  link: `/books/${id}`,
});

describe('bucketFollowUps', () => {
  it('sorts follow-ups into overdue, today and the next 7 days', () => {
    const b = bucketFollowUps(
      [
        f('late', '2026-12-10'),
        f('now', '2026-12-14'),
        f('soon', '2026-12-21'),
        f('later', '2026-12-22'),
      ],
      '2026-12-14',
    );
    expect(b.overdue.map((x) => x.id)).toEqual(['late']);
    expect(b.today.map((x) => x.id)).toEqual(['now']);
    expect(b.week.map((x) => x.id)).toEqual(['soon']);
  });
  it('rates red, amber or green', () => {
    expect(followUpRag(bucketFollowUps([f('a', '2026-12-01')], '2026-12-14'))).toBe('red');
    expect(followUpRag(bucketFollowUps([f('a', '2026-12-14')], '2026-12-14'))).toBe('amber');
    expect(followUpRag(bucketFollowUps([f('a', '2026-12-15')], '2026-12-14'))).toBe('green');
  });
  it('asks Rivet about what is due now, or the week when nothing is', () => {
    expect(rivetFollowUpPrompt(bucketFollowUps([f('a', '2026-12-14')], '2026-12-14'))).toContain(
      'due today (1)',
    );
    expect(rivetFollowUpPrompt(bucketFollowUps([], '2026-12-14'))).toContain('this week');
  });
});
