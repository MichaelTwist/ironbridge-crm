import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EngagementTabs } from '@/components/RecordTabs';
import { linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { MoneyView } from '../../../books/MoneyView';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Money · IronBridge HQ' };

export default async function EngagementMoneyPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/engagements/${id}/money`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('engagement')
      .select(
        'id, ref, title, organisation_id, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name)',
      )
      .eq('id', id)
      .maybeSingle(),
    'engagement',
  );
  if (!e) notFound();
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/engagements">
          Engagements
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/engagements/${id}`}>
          {e.ref}
        </Link>
      </nav>
      <PageHeader
        title={`Money: ${e.title}`}
        eyebrow={
          e.organisation && (
            <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
              {e.organisation.name}
            </Link>
          )
        }
      />
      <EngagementTabs id={id} current="money" />
      <MoneyView organisationId={e.organisation_id} engagementId={id} canWrite={session.canWrite} />
    </>
  );
}
