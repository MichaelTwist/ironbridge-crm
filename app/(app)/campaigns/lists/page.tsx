import Link from 'next/link';
import { ButtonLink, Empty, linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { CampaignsNav } from '../CampaignsNav';

export const metadata = { title: 'Mailing lists · IronBridge CRM' };

export default async function ListsPage() {
  const session = await requireSession('/campaigns/lists');
  const supabase = await supabaseServer();
  const lists = must(
    await supabase
      .from('mailing_list')
      .select('id, name, description, members:mailing_list_member(count)')
      .is('archived_at', null)
      .order('name'),
    'lists',
  );
  return (
    <>
      <CampaignsNav current="lists" />
      <PageHeader
        title="Mailing lists"
        eyebrow="Groups of contacts to send campaigns to"
        actions={session.canWrite && <ButtonLink href="/campaigns/lists/new">New list</ButtonLink>}
      />
      <div className="rounded-panel border border-line bg-surface">
        {lists.length === 0 ? (
          <Empty>No mailing lists yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {lists.map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div>
                  <Link className={`${linkClass} font-semibold`} href={`/campaigns/lists/${l.id}`}>
                    {l.name}
                  </Link>
                  {l.description && <p className="text-sm text-muted">{l.description}</p>}
                </div>
                <span className="text-sm text-muted tabular-nums">
                  {l.members[0]?.count ?? 0} contacts
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
