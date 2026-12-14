import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Badge,
  ButtonLink,
  dangerButton,
  Empty,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { campaignStats, rate } from '@/lib/campaign-stats';
import { isUuid, must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { deleteCampaign, stopCampaign } from '../actions';
import { CampaignPreview } from '../CampaignPreview';
import { CampaignsNav, SetupNotice } from '../CampaignsNav';
import { SendForm } from './SendForm';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const SAMPLE = { first_name: 'Alex', last_name: 'Example', organisation: 'Example Trading Ltd' };
const STATUS_TONE: Record<string, string> = {
  draft: 'proposed',
  sending: 'amber',
  sent: 'green',
  delivered: 'green',
  bounced: 'red',
  complained: 'red',
  failed: 'red',
};
const when = (iso: string | null) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : '');

export default async function CampaignPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/campaigns/${id}`);
  const { queued } = await searchParams;
  const supabase = await supabaseServer();
  const c = must(
    await supabase
      .from('campaign')
      .select('*, list:mailing_list!campaign_tenant_id_list_id_fkey(id, name)')
      .eq('id', id)
      .maybeSingle(),
    'campaign',
  );
  if (!c) notFound();
  const { data: setting } = await supabase
    .from('email_setting')
    .select('from_name, from_email, footer_text, sending_on')
    .maybeSingle();

  const isDraft = c.status === 'draft';
  const audience =
    isDraft && c.list_id
      ? must(
          await supabase.rpc('campaign_audience', {
            p_list: c.list_id,
            p_consent_only: c.consent_only,
          }),
          'audience',
        )
      : [];
  const eligible = audience.filter((a) => !a.blocked);
  const blocked = new Map<string, number>();
  for (const a of audience)
    if (a.blocked) blocked.set(a.blocked, (blocked.get(a.blocked) ?? 0) + 1);

  const messages = isDraft
    ? []
    : must(
        await supabase
          .from('campaign_message')
          .select(
            'id, email, status, error, sent_at, first_opened_at, open_count, first_clicked_at, click_count, replied_at, unsubscribed_at, contact:contact!campaign_message_tenant_id_contact_id_fkey(id, first_name, last_name)',
          )
          .eq('campaign_id', id)
          .order('email')
          .limit(5000),
        'recipients',
      );
  const stats = campaignStats(messages);
  const clicks = isDraft
    ? []
    : must(
        await supabase
          .from('email_event')
          .select('url')
          .eq('campaign_id', id)
          .eq('kind', 'clicked')
          .limit(20000),
        'clicks',
      );
  const linkCounts = new Map<string, number>();
  for (const k of clicks) if (k.url) linkCounts.set(k.url, (linkCounts.get(k.url) ?? 0) + 1);

  const firstEligible = eligible[0];
  const recipient = firstEligible
    ? {
        first_name: firstEligible.first_name,
        last_name: firstEligible.last_name,
        organisation: null,
      }
    : SAMPLE;

  return (
    <>
      <CampaignsNav current="campaigns" />
      <PageHeader
        title={c.name}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[c.status] ?? c.status}>{label(c.status)}</Badge>
            {c.list && (
              <>
                to{' '}
                <Link className={linkClass} href={`/campaigns/lists/${c.list.id}`}>
                  {c.list.name}
                </Link>
              </>
            )}
            {c.queued_at && <> · sent {when(c.queued_at)}</>}
            {c.consent_only && <> · consent only</>}
          </span>
        }
        actions={
          session.canWrite &&
          (isDraft ? (
            <>
              <ButtonLink href={`/campaigns/${id}/edit`} quiet>
                Edit
              </ButtonLink>
              <form action={deleteCampaign}>
                <input type="hidden" name="id" value={id} />
                <button type="submit" className={dangerButton}>
                  Delete draft
                </button>
              </form>
            </>
          ) : c.status === 'sending' ? (
            <form action={stopCampaign}>
              <input type="hidden" name="id" value={id} />
              <button type="submit" className={quietButton}>
                Stop sending
              </button>
            </form>
          ) : null)
        }
      />
      {queued && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Sending now. Results appear here as emails are delivered, opened and clicked.
        </p>
      )}

      {isDraft ? (
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <Panel title="Preview">
            <CampaignPreview
              subject={c.subject}
              preheader={c.preheader}
              body={c.body}
              recipient={recipient}
              fromName={setting?.from_name ?? 'IronBridge Applied Solutions'}
              fromEmail={setting?.from_email ?? null}
              footerText={setting?.footer_text ?? null}
            />
          </Panel>
          <div className="space-y-6">
            <Panel title="Who it goes to">
              {!c.list_id ? (
                <Empty>Choose a mailing list (Edit).</Empty>
              ) : (
                <>
                  <p className="text-sm">
                    <span className="font-display text-2xl font-semibold">{eligible.length}</span>{' '}
                    of {audience.length} on the list can be emailed.
                  </p>
                  {blocked.size > 0 && (
                    <ul className="mt-3 space-y-1 text-sm text-muted">
                      {[...blocked].map(([reason, n]) => (
                        <li key={reason}>
                          {n} left out: {label(reason).toLowerCase()}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 text-xs text-muted">
                    People marked &quot;do not contact&quot;, who unsubscribed, whose email bounced
                    or who are archived are always left out
                    {c.consent_only ? ', and so is anyone without consent recorded' : ''}.
                  </p>
                </>
              )}
            </Panel>
            {session.canWrite && (
              <Panel title="Send">
                {!setting?.sending_on ? (
                  <SetupNotice isAdmin={session.role === 'admin'} />
                ) : eligible.length === 0 ? (
                  <Empty>No one to send to yet.</Empty>
                ) : (
                  <SendForm id={id} count={eligible.length} />
                )}
              </Panel>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <section
            aria-label="Results"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
          >
            {[
              ['Sent', String(stats.sent), stats.waiting ? `${stats.waiting} waiting` : ''],
              ['Delivered', rate(stats.delivered, stats.sent), String(stats.delivered)],
              ['Opened', rate(stats.opened, stats.sent), String(stats.opened)],
              ['Clicked', rate(stats.clicked, stats.sent), String(stats.clicked)],
              ['Replied', String(stats.replied), ''],
              [
                'Unsubscribed',
                String(stats.unsubscribed),
                stats.bounced + stats.failed
                  ? `${stats.bounced + stats.failed} bounced or failed`
                  : '',
              ],
            ].map(([k, v, note]) => (
              <div key={k} className="rounded-panel border border-line bg-surface p-4">
                <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
                <p className="font-display text-2xl font-semibold tabular-nums">{v || '0'}</p>
                {note && <p className="text-xs text-muted">{note}</p>}
              </div>
            ))}
          </section>
          <p className="text-xs text-muted">
            Opens are a guide only: some mail apps load images for privacy without the person
            reading the email, and others block them.
          </p>
          {linkCounts.size > 0 && (
            <Panel title="Links clicked">
              <ul className="divide-y divide-line text-sm">
                {[...linkCounts]
                  .sort((a, b) => b[1] - a[1])
                  .map(([url, n]) => (
                    <li key={url} className="flex justify-between gap-3 py-1.5">
                      <span className="break-all">{url}</span>
                      <span className="tabular-nums">{n}</span>
                    </li>
                  ))}
              </ul>
            </Panel>
          )}
          <div className="overflow-x-auto rounded-panel border border-line bg-surface">
            {messages.length === 0 ? (
              <Empty>No one was sent this campaign.</Empty>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Opened</th>
                    <th className="px-4 py-3">Clicked</th>
                    <th className="px-4 py-3">Replied</th>
                  </tr>
                </thead>
                <tbody>
                  {messages.map((m) => (
                    <tr key={m.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3">
                        {m.contact ? (
                          <Link className={linkClass} href={`/contacts/${m.contact.id}`}>
                            {m.contact.first_name} {m.contact.last_name}
                          </Link>
                        ) : null}
                        <p className="text-muted">{m.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[m.status] ?? m.status}>{label(m.status)}</Badge>
                        {m.unsubscribed_at && (
                          <>
                            {' '}
                            <Badge tone="do_not_contact">Unsubscribed</Badge>
                          </>
                        )}
                        {m.error && <p className="mt-1 text-xs text-muted">{m.error}</p>}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {m.first_opened_at &&
                          `${when(m.first_opened_at)}${m.open_count > 1 ? ` (${m.open_count}×)` : ''}`}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {m.first_clicked_at &&
                          `${when(m.first_clicked_at)}${m.click_count > 1 ? ` (${m.click_count}×)` : ''}`}
                      </td>
                      <td className="px-4 py-3 text-muted">{when(m.replied_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <Panel title="What was sent">
            <CampaignPreview
              subject={c.subject}
              preheader={c.preheader}
              body={c.body}
              recipient={SAMPLE}
              fromName={setting?.from_name ?? 'IronBridge Applied Solutions'}
              fromEmail={setting?.from_email ?? null}
              footerText={setting?.footer_text ?? null}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
