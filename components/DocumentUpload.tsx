'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import {
  finishDocumentUpload,
  startDocumentUpload,
} from '@/app/(app)/engagements/[id]/programme/document-actions';
import { ACCEPT_ATTRIBUTE, ALLOWED_TYPES_TEXT, documentProblem } from '@/lib/documents';
import { primaryButton } from './ui';

/**
 * Adds one or more files to a plan item. Each file goes straight from the browser to storage
 * through a one-off link that the server hands out after checking the person and the file.
 */
export function DocumentUpload({ engagementId, taskId }: { engagementId: string; taskId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function uploadOne(file: File): Promise<string | null> {
    const problem = documentProblem(file.name, file.size);
    if (problem) return `${file.name}: ${problem}`;
    const ticket = await startDocumentUpload({
      taskId,
      fileName: file.name,
      sizeBytes: file.size,
    });
    if (!ticket.ok) return `${file.name}: ${ticket.error}`;
    const body = new FormData();
    body.append('cacheControl', '3600');
    body.append('', new Blob([file], { type: ticket.contentType }), file.name);
    const res = await fetch(ticket.signedUrl, {
      method: 'PUT',
      body,
      headers: { 'x-upsert': 'false' },
    }).catch(() => null);
    if (!res || !res.ok) return `${file.name}: the upload did not finish. Please try again.`;
    const done = await finishDocumentUpload({
      engagementId,
      taskId,
      path: ticket.path,
      fileName: file.name,
    });
    return done.ok ? null : `${file.name}: ${done.error}`;
  }

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setErrors([]);
    const problems: string[] = [];
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : 'Uploading…');
      const problem = await uploadOne(file);
      if (problem) problems.push(problem);
    }
    setBusy(null);
    setErrors(problems);
    if (input.current) input.current.value = '';
    router.refresh();
  }

  return (
    <div className="mb-4">
      <input
        ref={input}
        id={`upload-${taskId}`}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        onChange={onChange}
        disabled={busy !== null}
      />
      <label
        htmlFor={`upload-${taskId}`}
        className={`${primaryButton} cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}
      >
        {busy ?? 'Add documents'}
      </label>
      <p className="mt-2 text-xs text-muted">
        {ALLOWED_TYPES_TEXT}, up to 25 MB each. Kept privately in IronBridge HQ.
      </p>
      {errors.length > 0 && (
        <ul role="alert" className="mt-2 space-y-1 text-sm text-iron">
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
