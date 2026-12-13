/** Campaign results from the send log: how many were sent, delivered, opened, clicked and so on. */

export type MessageRow = {
  status: string;
  first_opened_at: string | null;
  first_clicked_at: string | null;
  replied_at: string | null;
  unsubscribed_at: string | null;
};

export type CampaignStats = {
  recipients: number;
  waiting: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  replied: number;
  unsubscribed: number;
  bounced: number;
  complained: number;
  failed: number;
  notSent: number;
};

const SENT = new Set(['sent', 'delivered', 'bounced', 'complained']);

export function campaignStats(rows: MessageRow[]): CampaignStats {
  const s: CampaignStats = {
    recipients: rows.length,
    waiting: 0,
    sent: 0,
    delivered: 0,
    opened: 0,
    clicked: 0,
    replied: 0,
    unsubscribed: 0,
    bounced: 0,
    complained: 0,
    failed: 0,
    notSent: 0,
  };
  for (const r of rows) {
    if (r.status === 'queued' || r.status === 'sending') s.waiting++;
    if (SENT.has(r.status)) s.sent++;
    if (r.status === 'delivered' || r.status === 'complained') s.delivered++;
    if (r.status === 'bounced') s.bounced++;
    if (r.status === 'complained') s.complained++;
    if (r.status === 'failed') s.failed++;
    if (r.status === 'cancelled') s.notSent++;
    if (r.first_opened_at) s.opened++;
    if (r.first_clicked_at) s.clicked++;
    if (r.replied_at) s.replied++;
    if (r.unsubscribed_at) s.unsubscribed++;
  }
  return s;
}

/** "42%" of the emails that were sent, or an empty string before anything is sent. */
export function rate(part: number, sent: number): string {
  if (!sent) return '';
  return `${Math.round((part / sent) * 100)}%`;
}
