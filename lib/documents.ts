/**
 * Documents on plan items: what can be uploaded and how it is shown. The storage bucket
 * "plan-documents" (migration 20261214210000) holds the same list of types and the same size limit,
 * so the database refuses anything this check lets through by mistake.
 */

export const DOCUMENT_BUCKET = 'plan-documents';
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;

/** File extension to the content type the file is stored with. */
const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  vsdx: 'application/vnd.ms-visio.drawing',
  vsd: 'application/vnd.visio',
  msg: 'application/vnd.ms-outlook',
  eml: 'message/rfc822',
  txt: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  zip: 'application/zip',
};

/** The accept list for the file picker, e.g. ".pdf,.docx,…". */
export const ACCEPT_ATTRIBUTE = Object.keys(TYPES)
  .map((ext) => `.${ext}`)
  .join(',');

export const ALLOWED_TYPES_TEXT =
  'PDF, Word, Excel, PowerPoint, Visio, Outlook email, text, CSV, images or zip';

/** The stored content type for a file name, or null if that kind of file isn't allowed. */
export function contentTypeFor(fileName: string): string | null {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return null;
  return TYPES[fileName.slice(dot + 1).toLowerCase()] ?? null;
}

/** Tidies a file name for display and download: no folders, no control characters, at most 255. */
export function cleanFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (clean.length <= 255) return clean;
  const dot = clean.lastIndexOf('.');
  const ext = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : '';
  return clean.slice(0, 255 - ext.length) + ext;
}

/** Why a file can't be uploaded, or null if it can. */
export function documentProblem(fileName: string, sizeBytes: number): string | null {
  if (!cleanFileName(fileName)) return 'That file has no name.';
  if (!contentTypeFor(fileName))
    return `That kind of file can't be added. Use ${ALLOWED_TYPES_TEXT}.`;
  if (!Number.isInteger(sizeBytes) || sizeBytes < 1) return 'That file is empty.';
  if (sizeBytes > MAX_DOCUMENT_BYTES) return 'That file is over 25 MB.';
  return null;
}

/** "840 bytes", "12 KB", "3.4 MB". */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Where a plan item's file is kept: <tenant>/<plan item>/<file id>. */
export function documentPath(tenantId: string, taskId: string, fileId: string): string {
  return `${tenantId}/${taskId}/${fileId}`;
}
