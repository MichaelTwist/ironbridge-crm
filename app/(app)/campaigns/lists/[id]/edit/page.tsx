import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { ListForm } from '../../ListForm';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Edit mailing list · IronBridge CRM' };

export default async function EditListPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/campaigns/lists/${id}/edit`);
  if (!session.canWrite) redirect(`/campaigns/lists/${id}`);
  const supabase = await supabaseServer();
  const list = must(
    await supabase.from('mailing_list').select('id, name, description').eq('id', id).maybeSingle(),
    'list',
  );
  if (!list) notFound();
  return (
    <>
      <PageHeader title={`Edit ${list.name}`} />
      <ListForm list={list} />
    </>
  );
}
