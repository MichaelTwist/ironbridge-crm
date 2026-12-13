import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { DocumentForm } from '../../DocumentForm';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Edit · IronBridge CRM' };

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
        'id, kind, ref, status, organisation_id, contact_id, engagement_id, title, issue_date, valid_until, customer_reference, notes',
      )
      .eq('id', id)
      .maybeSingle(),
    'document',
  );
  if (!doc) notFound();
  if (doc.kind === 'invoice' && doc.status !== 'draft') redirect(`/books/${id}`);
  const kind = doc.kind === 'invoice' ? 'invoice' : 'quote';
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href={`/books/${id}`}>
          {doc.ref ?? 'Draft invoice'}
        </Link>
      </nav>
      <PageHeader title="Edit details" />
      <DocumentForm kind={kind} doc={doc} />
    </>
  );
}
