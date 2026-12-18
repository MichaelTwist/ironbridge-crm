import { notFound, redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { DOCUMENT_BUCKET } from '@/lib/documents';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * Downloads a plan item document. The database checks the reader (Delivery read access, own
 * tenant), then storage gives a link that works for one minute and always downloads the file
 * rather than opening it in the storage site.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  await requireSession(`/documents/${id}`);
  const supabase = await supabaseServer();
  const { data: doc } = await supabase
    .from('plan_document')
    .select('storage_path, file_name')
    .eq('id', id)
    .maybeSingle();
  if (!doc) notFound();
  const { data, error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .createSignedUrl(doc.storage_path, 60, { download: doc.file_name });
  if (error || !data) throw new Error('Could not open the document. Please try again.');
  redirect(data.signedUrl);
}
