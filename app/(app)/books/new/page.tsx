import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { DocumentForm } from '../DocumentForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'New quote or invoice · IronBridge CRM' };

export default async function NewDocumentPage({ searchParams }: Props) {
  const params = await searchParams;
  const kind = params.kind === 'invoice' ? 'invoice' : params.kind === 'order' ? 'order' : 'quote';
  const session = await requireSession(`/books/new`);
  if (!session.canWrite) redirect('/books');
  const org = params.organisation_id;
  const eng = params.engagement_id;
  return (
    <>
      <PageHeader
        title={
          kind === 'quote' ? 'New quote' : kind === 'order' ? 'New sales order' : 'New invoice'
        }
        eyebrow="Books"
      />
      <DocumentForm
        kind={kind}
        organisationId={isUuid(org) ? org : null}
        engagementId={isUuid(eng) ? eng : null}
      />
    </>
  );
}
