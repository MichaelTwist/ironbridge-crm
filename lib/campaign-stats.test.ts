import { describe, expect, it } from 'vitest';
import { campaignStats, rate } from './campaign-stats';

const row = (status: string, extra: Partial<Record<string, string>> = {}) => ({
  status,
  first_opened_at: null,
  first_clicked_at: null,
  replied_at: null,
  unsubscribed_at: null,
  ...extra,
});

describe('campaignStats', () => {
  it('counts each outcome once', () => {
    const s = campaignStats([
      row('delivered', { first_opened_at: 'x', first_clicked_at: 'x', replied_at: 'x' }),
      row('delivered', { first_opened_at: 'x', unsubscribed_at: 'x' }),
      row('bounced'),
      row('complained'),
      row('failed'),
      row('queued'),
      row('cancelled'),
      row('sent'),
    ]);
    expect(s).toMatchObject({
      recipients: 8,
      waiting: 1,
      sent: 5,
      delivered: 3,
      opened: 2,
      clicked: 1,
      replied: 1,
      unsubscribed: 1,
      bounced: 1,
      complained: 1,
      failed: 1,
      notSent: 1,
    });
  });
  it('gives rates against emails sent', () => {
    expect(rate(1, 3)).toBe('33%');
    expect(rate(0, 0)).toBe('');
  });
});
