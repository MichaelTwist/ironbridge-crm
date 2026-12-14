import Link from 'next/link';
import { Badge, Empty, linkClass, Panel } from '@/components/ui';
import { must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { clearEmailOptOut, recordEmailOptOut } from '@/app/(app)/campaigns/contact-actions';

const VERB: Record<string, string> = {
  sent: 'Sent',
  delivered: 'Delivered',
  delayed: 'Delivery delayed',
  opened: 'Opened',
  clicked: 'Clicked',
  bounced: 'Bounced',
  complained: 'Marked as spam',
  failed: 'Failed to send',
  replied: 'Replied',
  unsubscribed: 'Unsubscribed',
};

/** Campaign email to and from a contact: what was sent, what they did, and their replies. */
export async function EmailPanel({
  contactId,
  optOutAt,
  bouncedAt,
  canWrite,
  isAdmin,
}: {
  contactId: string;
  optOutAt: string | null;
  bouncedAt: string | null;
  canWrite: boolean;
  isAdmin: boolean;
}) {
  const supabase = await supabaseServer();
  const [events, replies] = await Promise.all([
    supabase
      .from('email_event')
      .select(
        'id, kind, url, detail, occurred_at, campaign:campaign!email_event_tenant_id_campaign_id_fkey(id, name)',
      )
      .eq('contact_id', contactId)
      .order('occurred_at', { ascending: false })
      .limit(100),
    supabase
      .from('email_reply')
      .select('id, subject, body_text, received_at, campaign_id')
      .eq('contact_id', contactId)
      .order('received_at', { ascending: false })
      .limit(20),
  ]);
  const rows = must(events, 'email history');
  const replyRows = must(replies, 'replies');
  const at = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

  return (
    <Panel title="Campaign email">
      {(optOutAt || bouncedAt) && (
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          {optOutAt && <Badge tone="do_not_contact">Unsubscribed {formatDate(optOutAt)}</Badge>}
          {bouncedAt && <Badge tone="do_not_contact">Email bounced {formatDate(bouncedAt)}</Badge>}
        </p>
      )}
      {replyRows.length > 0 && (
        <div className="mb-4 space-y-3">
          {replyRows.map((r) => (
            <details key={r.id} className="rounded-tile border border-line bg-paper p-3 text-sm">
              <summary className="cursor-pointer font-medium">
                Reply: {r.subject || '(no subject)'}{' '}
                <span className="font-normal text-muted">· {at(r.received_at)}</span>
              </summary>
              <p className="mt-2 whitespace-pre-wrap">{r.body_text?.slice(0, 5000)}</p>
            </details>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <Empty>No campaign email yet.</Empty>
      ) : (
        <ol className="space-y-1.5 text-sm">
          {rows.map((e) => (
            <li key={e.id}>
              <span className="font-medium">{VERB[e.kind] ?? label(e.kind)}</span>
              {e.campaign && (
                <>
                  {' '}
                  <Link className={linkClass} href={`/campaigns/${e.campaign.id}`}>
                    {e.campaign.name}
                  </Link>
                </>
              )}
              {e.url && <span className="break-all text-muted"> · {e.url}</span>}
              {e.detail && <span className="text-muted"> · {e.detail}</span>}
              <span className="text-muted"> · {at(e.occurred_at)}</span>
            </li>
          ))}
        </ol>
      )}
      {canWrite && !optOutAt && (
        <form action={recordEmailOptOut} className="mt-4">
          <input type="hidden" name="id" value={contactId} />
          <button type="submit" className="min-h-9 text-sm text-muted underline underline-offset-4">
            They asked not to get campaign email
          </button>
        </form>
      )}
      {isAdmin && optOutAt && (
        <form action={clearEmailOptOut} className="mt-4">
          <input type="hidden" name="id" value={contactId} />
          <button type="submit" className="min-h-9 text-sm text-muted underline underline-offset-4">
            They asked to hear from us again (clear the unsubscribe)
          </button>
        </form>
      )}
    </Panel>
  );
}
