import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { EngagementForm } from '../../EngagementForm';

type Props = { params: Promise<{ id: string }> };

export default async function EditEngagementPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/engagements/${id}/edit`);
  if (!session.canWrite) redirect(`/engagements/${id}`);
  const supabase = await supabaseServer();
  const engagement = must(
    await supabase.from('engagement').select('*').eq('id', id).maybeSingle(),
    'engagement',
  );
  if (!engagement) notFound();
  return (
    <>
      <PageHeader title={`Edit ${engagement.ref}`} />
      <EngagementForm engagement={engagement} />
    </>
  );
}
