import { describe, expect, it } from 'vitest';
import {
  outlookHref,
  cancelSummary,
  historyNote,
  isPlainEmail,
  mailtoHref,
  moveSummary,
  movedEnd,
  overlaps,
  type DiarySnapshot,
} from './proposals';

const visit: DiarySnapshot = {
  title: 'Site visit',
  starts_at: '2026-12-14T10:00:00.000Z',
  ends_at: '2026-12-14T11:30:00.000Z',
  all_day: false,
  updated_at: '2026-12-10T09:00:00.000Z',
};

describe('movedEnd', () => {
  it('keeps the length when no end is given', () => {
    expect(movedEnd(visit, '2026-12-17T14:00:00.000Z', null)).toBe('2026-12-17T15:30:00.000Z');
  });
  it('uses the end given', () => {
    expect(movedEnd(visit, '2026-12-17T14:00:00.000Z', '2026-12-17T14:30:00.000Z')).toBe(
      '2026-12-17T14:30:00.000Z',
    );
  });
  it('leaves an entry with no end without one', () => {
    expect(movedEnd({ ...visit, ends_at: null }, '2026-12-17T14:00:00.000Z', null)).toBeNull();
  });
});

describe('summaries', () => {
  it('describes a move in UK time, across the clocks changing', () => {
    // 30 Mar 2027 is in British Summer Time: 09:00 UTC is 10:00 in London.
    expect(moveSummary(visit, '2027-03-30T09:00:00.000Z', '2027-03-30T10:30:00.000Z')).toBe(
      'Move “Site visit” from Mon, 14 Dec 2026 at 10:00 to Tue, 30 Mar 2027 at 10:00–11:30',
    );
  });
  it('describes a cancellation', () => {
    expect(cancelSummary(visit)).toBe(
      'Cancel “Site visit” on Mon, 14 Dec 2026 at 10:00 (removes it from the diary)',
    );
  });
  it('gives an all-day entry its date only', () => {
    expect(cancelSummary({ ...visit, all_day: true })).toBe(
      'Cancel “Site visit” on Mon, 14 Dec 2026 (removes it from the diary)',
    );
  });
});

describe('overlaps', () => {
  const at = (s: string, e: string | null = null) => ({ starts_at: s, ends_at: e });
  it('finds a clash', () => {
    expect(
      overlaps(
        at('2026-12-17T10:00:00Z', '2026-12-17T11:00:00Z'),
        at('2026-12-17T10:30:00Z', '2026-12-17T11:30:00Z'),
      ),
    ).toBe(true);
  });
  it('treats back-to-back as no clash', () => {
    expect(
      overlaps(
        at('2026-12-17T10:00:00Z', '2026-12-17T11:00:00Z'),
        at('2026-12-17T11:00:00Z', '2026-12-17T12:00:00Z'),
      ),
    ).toBe(false);
  });
  it('counts an entry with no end as half an hour', () => {
    expect(overlaps(at('2026-12-17T10:00:00Z'), at('2026-12-17T10:20:00Z'))).toBe(true);
    expect(overlaps(at('2026-12-17T10:00:00Z'), at('2026-12-17T10:30:00Z'))).toBe(false);
  });
});

describe('mailtoHref', () => {
  const draft = {
    to_name: 'Sam Example',
    to_email: 'sam@example.com',
    subject: 'Moving our site visit & lunch',
    body: 'Hello Sam,\nCould we move to Thursday?',
  };
  it('opens a draft with the subject and body encoded, line breaks as CRLF', () => {
    expect(mailtoHref(draft)).toBe(
      'mailto:sam@example.com?subject=Moving%20our%20site%20visit%20%26%20lunch&body=Hello%20Sam%2C%0D%0ACould%20we%20move%20to%20Thursday%3F',
    );
  });
  it('refuses an address that could add recipients or headers', () => {
    expect(mailtoHref({ ...draft, to_email: 'sam@example.com?cc=other@example.com' })).toBeNull();
    expect(mailtoHref({ ...draft, to_email: 'a@example.com,b@example.com' })).toBeNull();
    expect(mailtoHref({ ...draft, to_email: 'sam@example.com?bcc=x' })).toBeNull();
    expect(isPlainEmail('sam@example.com')).toBe(true);
  });
});

describe('historyNote', () => {
  it('tells the model what happened to earlier proposals', () => {
    expect(
      historyNote([
        { kind: 'move_diary', summary: 'Move “A”', status: 'applied' },
        { kind: 'email_draft', summary: 'Email draft to Sam', status: 'drafted' },
      ]),
    ).toContain('Move “A” (confirmed and done); Email draft to Sam (draft shown');
    expect(historyNote([])).toBe('');
  });
});

describe('outlookHref', () => {
  it('opens a filled-in Outlook message with spaces and new lines kept', () => {
    const href = outlookHref({
      to_name: 'Ann Able',
      to_email: 'ann@example.com',
      subject: 'Your quote & next steps',
      body: 'Hi Ann,\nJust checking in.',
    });
    expect(href).toBe(
      'https://outlook.office.com/mail/deeplink/compose?to=ann%40example.com&subject=Your%20quote%20%26%20next%20steps&body=Hi%20Ann%2C%0AJust%20checking%20in.',
    );
  });
  it('refuses an address that could carry extra headers', () => {
    expect(
      outlookHref({
        to_name: 'X',
        to_email: 'a@example.com?cc=b@example.com',
        subject: 's',
        body: 'b',
      }),
    ).toBeNull();
  });
});
