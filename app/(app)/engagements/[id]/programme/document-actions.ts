'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { canWriteIn, requireWriter } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import {
  cleanFileName,
  contentTypeFor,
  DOCUMENT_BUCKET,
  documentPath,
  documentProblem,
} from '@/lib/documents';
import { supabaseServer } from '@/lib/supabase/server';

export type UploadTicket =
  { ok: true; path: string; signedUrl: string; contentType: string } | { ok: false; error: string };

async function writerForDelivery() {
  const session = await requireWriter();
  if (!canWriteIn(session, 'delivery'))
    throw new Error('You can view the plan but not add or remove documents.');
  return session;
}

/**
 * Step 1 of an upload: checks the file and the plan item, then asks storage (as the signed-in
 * person, so the storage rules apply) for a one-off upload link. The browser sends the file
 * straight to storage, which keeps large files off the web server.
 */
export async function startDocumentUpload(input: {
  taskId: string;
  fileName: string;
  sizeBytes: number;
}): Promise<UploadTicket> {
  const session = await writerForDelivery();
  if (!isUuid(input.taskId)) return { ok: false, error: 'That plan item no longer exists.' };
  const problem = documentProblem(input.fileName, input.sizeBytes);
  if (problem) return { ok: false, error: problem };
  const supabase = await supabaseServer();
  const { data: task } = await supabase
    .from('programme_task')
    .select('id')
    .eq('id', input.taskId)
    .maybeSingle();
  if (!task) return { ok: false, error: 'That plan item no longer exists.' };

  const path = documentPath(session.tenantId, input.taskId, crypto.randomUUID());
  const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: 'Storage refused the upload. Please try again.' };
  return {
    ok: true,
    path,
    signedUrl: data.signedUrl,
    contentType: contentTypeFor(input.fileName) as string,
  };
}

/** Step 2: once the file is in storage, records it on the plan item. */
export async function finishDocumentUpload(input: {
  engagementId: string;
  taskId: string;
  path: string;
  fileName: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await writerForDelivery();
  if (!isUuid(input.engagementId) || !isUuid(input.taskId))
    return { ok: false, error: 'That plan item no longer exists.' };
  const parts = input.path.split('/');
  if (
    parts.length !== 3 ||
    parts[0] !== session.tenantId ||
    parts[1] !== input.taskId ||
    !isUuid(parts[2])
  )
    return { ok: false, error: 'That upload is not for this plan item.' };
  const fileName = cleanFileName(input.fileName);
  const contentType = contentTypeFor(fileName);
  if (!contentType) return { ok: false, error: "That kind of file can't be added." };

  const supabase = await supabaseServer();
  const storage = supabase.storage.from(DOCUMENT_BUCKET);
  // Trust storage, not the browser, for the size.
  const { data: info, error: infoError } = await storage.info(input.path);
  if (infoError || !info) return { ok: false, error: 'The file did not arrive. Please try again.' };
  const size = Number(info.size ?? (info.metadata as { size?: number } | undefined)?.size ?? 0);

  const { error } = await supabase.from('plan_document').insert({
    tenant_id: session.tenantId,
    programme_task_id: input.taskId,
    storage_path: input.path,
    file_name: fileName,
    content_type: contentType,
    size_bytes: size,
  });
  if (error) {
    await storage.remove([input.path]);
    return { ok: false, error: 'The document could not be saved. Please try again.' };
  }
  revalidatePath(`/engagements/${input.engagementId}`, 'layout');
  return { ok: true };
}

/** Removes a document: the file first, then its record. */
export async function deleteDocument(formData: FormData) {
  await writerForDelivery();
  const id = formData.get('id');
  const engagementId = formData.get('engagement_id');
  const taskId = formData.get('task_id');
  if (!isUuid(id) || !isUuid(engagementId) || !isUuid(taskId)) redirect('/engagements');
  const supabase = await supabaseServer();
  const { data: doc } = await supabase
    .from('plan_document')
    .select('id, storage_path')
    .eq('id', id)
    .maybeSingle();
  if (doc) {
    const { error: fileError } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .remove([doc.storage_path]);
    if (fileError) throw new Error('Could not remove the file. Please try again.');
    const { error } = await supabase.from('plan_document').delete().eq('id', doc.id);
    if (error) throw new Error(`Could not remove the document (${error.code})`);
  }
  revalidatePath(`/engagements/${engagementId}`, 'layout');
  redirect(`/engagements/${engagementId}/programme/${taskId}#documents`);
}
