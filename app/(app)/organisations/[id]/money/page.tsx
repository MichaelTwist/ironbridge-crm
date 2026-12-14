import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClientTabs } from '@/components/RecordTabs';
import { linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { MoneyView } from '../../../books/MoneyView';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Money · IronBridge HQ' };

export default async function OrganisationMoneyPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/organisations/${id}/money`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('id, name').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/organisations">
          Companies
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/organisations/${id}`}>
          {org.name}
        </Link>
      </nav>
      <PageHeader title={`Money: ${org.name}`} eyebrow="Quotes, orders and invoices" />
      <ClientTabs id={id} current="money" />
      <MoneyView organisationId={id} canWrite={session.canWrite} />
    </>
  );
}
