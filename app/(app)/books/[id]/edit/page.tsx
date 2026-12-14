import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ModuleHint } from '@/components/ModuleContext';
import { linkClass, PageHeader } from '@/components/ui';
import { moduleForDocument } from '@/lib/nav';
import { canWriteIn, requireSession } from '@/lib/auth/session';
import { asDocKind } from '@/lib/books';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { DocumentForm } from '../../DocumentForm';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Edit · IronBridge HQ' };

export default async function EditDocumentPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/books/${id}/edit`);
  if (!session.canWrite) redirect(`/books/${id}`);
  const supabase = await supabaseServer();
  const doc = must(
    await supabase
      .from('sales_document')
      .select(
        'id, kind, ref, status, organisation_id, contact_id, engagement_id, title, issue_date, due_date, valid_until, follow_up_on, customer_reference, notes',
      )
      .eq('id', id)
      .maybeSingle(),
    'document',
  );
  if (!doc) notFound();
  const kind = asDocKind(doc.kind);
  if ((kind === 'invoice' || kind === 'bill') && doc.status !== 'draft') redirect(`/books/${id}`);
  if (!canWriteIn(session, moduleForDocument(kind))) redirect(`/books/${id}`);
  return (
    <>
      <ModuleHint module={moduleForDocument(kind)} />
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href={`/books/${id}`}>
          {doc.ref ?? 'Draft'}
        </Link>
      </nav>
      <PageHeader title="Edit details" />
      <DocumentForm kind={kind} doc={doc} />
    </>
  );
}
