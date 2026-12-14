import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { ListForm } from '../ListForm';

export const metadata = { title: 'New mailing list · IronBridge CRM' };

export default async function NewListPage() {
  const session = await requireSession('/campaigns/lists/new');
  if (!session.canWrite) redirect('/campaigns/lists');
  return (
    <>
      <PageHeader title="New mailing list" />
      <ListForm />
    </>
  );
}
