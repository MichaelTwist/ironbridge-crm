import { DocumentUpload } from '@/components/DocumentUpload';
import { Empty, linkClass, Panel } from '@/components/ui';
import { must } from '@/lib/data/db';
import { formatBytes } from '@/lib/documents';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate } from '@/lib/time';
import { deleteDocument } from '@/app/(app)/engagements/[id]/programme/document-actions';

/** Documents on a plan item: upload, download and remove. */
export async function DocumentsPanel({
  engagementId,
  taskId,
  canWrite,
}: {
  engagementId: string;
  taskId: string;
  canWrite: boolean;
}) {
  const supabase = await supabaseServer();
  const [docs, users] = await Promise.all([
    supabase
      .from('plan_document')
      .select('id, file_name, size_bytes, created_at, created_by')
      .eq('programme_task_id', taskId)
      .order('created_at', { ascending: false })
      .then((r) => must(r, 'documents')),
    supabase
      .from('app_user')
      .select('id, display_name')
      .then((r) => must(r, 'users')),
  ]);
  const names = new Map(users.map((u) => [u.id, u.display_name]));
  return (
    <Panel title="Documents">
      {canWrite && <DocumentUpload engagementId={engagementId} taskId={taskId} />}
      {docs.length === 0 ? (
        <Empty>No documents yet.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <a className={`${linkClass} break-all font-medium`} href={`/documents/${d.id}`}>
                  {d.file_name}
                </a>
                <p className="text-xs text-muted">
                  {formatBytes(d.size_bytes)} · {names.get(d.created_by ?? '') ?? 'Someone'} ·{' '}
                  {formatDate(d.created_at)}
                </p>
              </div>
              {canWrite && (
                <form action={deleteDocument}>
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="engagement_id" value={engagementId} />
                  <input type="hidden" name="task_id" value={taskId} />
                  <button
                    type="submit"
                    className="min-h-8 text-xs text-muted underline underline-offset-4"
                  >
                    Remove
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
