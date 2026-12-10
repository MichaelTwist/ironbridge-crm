import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { EngagementForm } from '../EngagementForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'New engagement · IronBridge CRM' };

export default async function NewEngagementPage({ searchParams }: Props) {
  const session = await requireSession('/engagements/new');
  if (!session.canWrite) redirect('/engagements');
  const org = (await searchParams).organisation_id;
  return (
    <>
      <PageHeader title="New engagement" />
      <EngagementForm organisationId={isUuid(org) ? org : null} />
    </>
  );
}
