import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { CampaignForm } from '../../CampaignForm';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Edit campaign · IronBridge CRM' };

export default async function EditCampaignPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/campaigns/${id}/edit`);
  if (!session.canWrite) redirect(`/campaigns/${id}`);
  const supabase = await supabaseServer();
  const c = must(
    await supabase.from('campaign').select('*').eq('id', id).maybeSingle(),
    'campaign',
  );
  if (!c) notFound();
  if (c.status !== 'draft') redirect(`/campaigns/${id}`);
  return (
    <>
      <PageHeader title={`Edit ${c.name}`} />
      <CampaignForm campaign={c} />
    </>
  );
}
