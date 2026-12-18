import { redirect } from 'next/navigation';
import { ModuleHint } from '@/components/ModuleContext';
import { PageHeader } from '@/components/ui';
import { moduleForDocument } from '@/lib/nav';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { asDocKind, DOC_KIND } from '@/lib/books';
import { DocumentForm } from '../DocumentForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'New document · IronBridge HQ' };

export default async function NewDocumentPage({ searchParams }: Props) {
  const params = await searchParams;
  const kind = asDocKind(params.kind);
  const module = moduleForDocument(kind);
  const session = await requireSession(`/books/new`);
  if (!canWriteIn(session, module)) redirect('/books');
  const org = params.organisation_id;
  const eng = params.engagement_id;
  return (
    <>
      <ModuleHint module={module} />
      <PageHeader
        title={`New ${DOC_KIND[kind].one.toLowerCase()}`}
        eyebrow={module === 'books' ? 'Books' : 'CRM'}
      />
      <DocumentForm
        kind={kind}
        organisationId={isUuid(org) ? org : null}
        engagementId={isUuid(eng) ? eng : null}
      />
    </>
  );
}
