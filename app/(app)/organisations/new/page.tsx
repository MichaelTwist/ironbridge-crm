import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { OrganisationForm } from '../OrganisationForm';

export const metadata = { title: 'Add organisation · IronBridge CRM' };

export default async function NewOrganisationPage() {
  const session = await requireSession('/organisations/new');
  if (!session.canWrite) redirect('/organisations');
  return (
    <>
      <PageHeader title="Add organisation" />
      <OrganisationForm />
    </>
  );
}
