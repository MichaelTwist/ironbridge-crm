import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { ContactForm } from '../ContactForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Add contact · IronBridge CRM' };

export default async function NewContactPage({ searchParams }: Props) {
  const session = await requireSession('/contacts/new');
  if (!session.canWrite) redirect('/contacts');
  const org = (await searchParams).organisation_id;
  return (
    <>
      <PageHeader title="Add contact" />
      <ContactForm organisationId={isUuid(org) ? org : null} />
    </>
  );
}
