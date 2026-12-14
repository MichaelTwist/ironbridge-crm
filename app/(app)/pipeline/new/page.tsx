import { redirect } from 'next/navigation';
import { ModuleHint } from '@/components/ModuleContext';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { dealFormOptions } from '@/lib/data/pipeline';
import { DealForm } from '../DealForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'New deal · IronBridge HQ' };

export default async function NewDealPage({ searchParams }: Props) {
  const session = await requireSession('/pipeline/new');
  if (!session.canWrite) redirect('/pipeline');
  const params = await searchParams;
  const options = await dealFormOptions();
  const org = params.organisation_id;
  const contact = params.contact_id;
  const enquiry = params.enquiry_id;
  return (
    <>
      <ModuleHint module="crm" />
      <PageHeader title="New deal" eyebrow="Pipeline" />
      <DealForm
        {...options}
        defaults={{
          organisationId: isUuid(org) ? org : null,
          contactId: isUuid(contact) ? contact : null,
          enquiryId: isUuid(enquiry) ? enquiry : null,
          title: typeof params.title === 'string' ? params.title.slice(0, 120) : undefined,
        }}
      />
    </>
  );
}
