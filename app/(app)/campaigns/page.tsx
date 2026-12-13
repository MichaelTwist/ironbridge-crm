import Link from 'next/link';
import { Badge, ButtonLink, Empty, linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { campaignStats, rate } from '@/lib/campaign-stats';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate } from '@/lib/time';
import { CampaignsNav, SetupNotice } from './CampaignsNav';

export const metadata = { title: 'Campaigns · IronBridge CRM' };

const TONE: Record<string, string> = { draft: 'proposed', sending: 'amber', sent: 'green' };

export default async function CampaignsPage() {
  const session = await requireSession('/campaigns');
  const supabase = await supabaseServer();
  const [campaigns, messages, setting] = await Promise.all([
    supabase
      .from('campaign')
      .select(
        'id, name, subject, status, queued_at, created_at, list:mailing_list!campaign_tenant_id_list_id_fkey(id, name)',
      )
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('campaign_message')
      .select('campaign_id, status, first_opened_at, first_clicked_at, replied_at, unsubscribed_at')
      .limit(20000),
    supabase.from('email_setting').select('sending_on').maybeSingle(),
  ]);
  const rows = must(campaigns, 'campaigns');
  const sent = must(messages, 'campaign results');
  const byCampaign = new Map<string, typeof sent>();
  for (const m of sent)
    byCampaign.set(m.campaign_id, [...(byCampaign.get(m.campaign_id) ?? []), m]);

  return (
    <>
      <CampaignsNav current="campaigns" />
      <PageHeader
        title="Campaigns"
        eyebrow="Marketing email to your mailing lists, with opens, clicks and replies tracked"
        actions={session.canWrite && <ButtonLink href="/campaigns/new">New campaign</ButtonLink>}
      />
      {!setting.data?.sending_on && <SetupNotice isAdmin={session.role === 'admin'} />}
      <div className="overflow-x-auto rounded-panel border border-line bg-surface">
        {rows.length === 0 ? (
          <Empty>
            No campaigns yet. Start with a mailing list, then write a campaign to send to it.
          </Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">List</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Sent</th>
                <th className="px-4 py-3 text-right">Opened</th>
                <th className="px-4 py-3 text-right">Clicked</th>
                <th className="px-4 py-3 text-right">Replied</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const s = campaignStats(byCampaign.get(c.id) ?? []);
                return (
                  <tr key={c.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      <Link className={`${linkClass} font-medium`} href={`/campaigns/${c.id}`}>
                        {c.name}
                      </Link>
                      <p className="text-muted">
                        {c.queued_at
                          ? `Sent ${formatDate(c.queued_at)}`
                          : `Created ${formatDate(c.created_at)}`}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {c.list && (
                        <Link className={linkClass} href={`/campaigns/lists/${c.list.id}`}>
                          {c.list.name}
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={TONE[c.status] ?? c.status}>{label(c.status)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.sent || ''}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{rate(s.opened, s.sent)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{rate(s.clicked, s.sent)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.sent ? s.replied : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
