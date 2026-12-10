import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { OrganisationForm } from '../../OrganisationForm';

type Props = { params: Promise<{ id: string }> };

export default async function EditOrganisationPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/organisations/${id}/edit`);
  if (!session.canWrite) redirect(`/organisations/${id}`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('*').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  return (
    <>
      <PageHeader title={`Edit ${org.name}`} />
      <OrganisationForm org={org} />
    </>
  );
}
