import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { CampaignForm } from '../CampaignForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'New campaign · IronBridge CRM' };

export default async function NewCampaignPage({ searchParams }: Props) {
  const session = await requireSession('/campaigns/new');
  if (!session.canWrite) redirect('/campaigns');
  const list = (await searchParams).list_id;
  return (
    <>
      <PageHeader title="New campaign" />
      <CampaignForm {...(isUuid(list) ? { listId: list } : {})} />
    </>
  );
}
