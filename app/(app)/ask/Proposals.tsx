'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Badge, linkClass, primaryButton, quietButton } from '@/components/ui';
import {
  mailtoHref,
  outlookHref,
  STATUS_LABEL,
  type EmailDraft,
  type ProposalKind,
  type ProposalStatus,
} from '@/lib/assistant/proposals';
import { confirmAction, confirmAll, dismissAction } from './actions';

export type ProposalView = {
  id: string;
  kind: ProposalKind;
  status: ProposalStatus;
  summary: string;
  reason: string | null;
  diaryLink: string | null;
  contactLink: string | null;
  email: EmailDraft | null;
  /** Older than a day: can no longer be confirmed. */
  expired: boolean;
};

const TONE: Record<ProposalStatus, string> = {
  proposed: 'amber',
  applied: 'green',
  dismissed: '',
  drafted: '',
};

function Pending({ idle, busy, className }: { idle: string; busy: string; className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? busy : idle}
    </button>
  );
}

function Problem({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
      {message}
    </p>
  );
}

function Decide({ id }: { id: string }) {
  const [confirmState, confirm] = useActionState(confirmAction, null);
  const [dismissState, dismiss] = useActionState(dismissAction, null);
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={confirm}>
          <input type="hidden" name="id" value={id} />
          <Pending idle="Confirm" busy="Doing it…" className={primaryButton} />
        </form>
        <form action={dismiss}>
          <input type="hidden" name="id" value={id} />
          <Pending idle="Dismiss" busy="Dismissing…" className={quietButton} />
        </form>
      </div>
      <Problem message={confirmState?.error ?? dismissState?.error} />
    </>
  );
}

function Email({ draft }: { draft: EmailDraft }) {
  const [copied, setCopied] = useState(false);
  const href = mailtoHref(draft);
  const outlook = outlookHref(draft);
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p>
        <span className="text-muted">To:</span> {draft.to_name} &lt;{draft.to_email}&gt;
      </p>
      <p>
        <span className="text-muted">Subject:</span> {draft.subject}
      </p>
      <div className="rounded-tile border border-line bg-paper p-3 whitespace-pre-wrap">
        {draft.body}
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        {outlook && (
          <a href={outlook} target="_blank" rel="noopener noreferrer" className={primaryButton}>
            Open in Outlook
          </a>
        )}
        {href && (
          <a href={href} className={quietButton}>
            Other email app
          </a>
        )}
        <button
          type="button"
          className={quietButton}
          onClick={async () => {
            await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
            setCopied(true);
          }}
        >
          {copied ? 'Copied' : 'Copy text'}
        </button>
      </div>
      <p className="text-xs text-muted">
        HQ doesn&apos;t send this. It opens as a new message in Outlook (or your email app) for you
        to check and send.
      </p>
    </div>
  );
}

function Card({ p, canDecide }: { p: ProposalView; canDecide: boolean }) {
  const waiting = p.status === 'proposed';
  return (
    <li className="rounded-tile border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-medium">{p.summary}</p>
        <Badge tone={TONE[p.status]}>
          {waiting && p.expired ? 'Expired' : STATUS_LABEL[p.status]}
        </Badge>
      </div>
      {p.reason && <p className="mt-1 text-sm text-muted">{p.reason}</p>}
      {(p.diaryLink || p.contactLink) && (
        <p className="mt-1 text-sm">
          {p.diaryLink && (
            <Link className={linkClass} href={p.diaryLink}>
              Open the diary entry
            </Link>
          )}
          {p.contactLink && (
            <Link className={linkClass} href={p.contactLink}>
              Open the contact
            </Link>
          )}
        </p>
      )}
      {p.email && <Email draft={p.email} />}
      {waiting && canDecide && !p.expired && <Decide id={p.id} />}
      {waiting && p.expired && (
        <p className="mt-2 text-sm text-muted">
          More than a day old, so it can&apos;t be confirmed. Ask again for an up-to-date proposal.
        </p>
      )}
    </li>
  );
}

function ConfirmAll({ questionId, count }: { questionId: string; count: number }) {
  const [state, act] = useActionState(confirmAll, null);
  return (
    <form action={act} className="mt-3">
      <input type="hidden" name="question" value={questionId} />
      <Pending idle={`Confirm all ${count} changes`} busy="Doing them…" className={primaryButton} />
      <Problem message={state?.error} />
    </form>
  );
}

/** The changes and drafts proposed in one answer, with the buttons to decide on them. */
export function Proposals({
  questionId,
  items,
  canDecide,
}: {
  questionId: string;
  items: ProposalView[];
  canDecide: boolean;
}) {
  if (items.length === 0) return null;
  const waiting = items.filter((p) => p.status === 'proposed' && !p.expired).length;
  return (
    <section aria-label="Proposed changes and drafts" className="mt-4">
      <h3 className="text-sm font-semibold">
        {waiting > 0 ? 'For you to confirm' : 'Proposed changes and drafts'}
      </h3>
      <p className="text-xs text-muted">
        Nothing in the diary changes until you press Confirm. Emails are drafts you send yourself.
      </p>
      <ul className="mt-2 space-y-3">
        {items.map((p) => (
          <Card key={p.id} p={p} canDecide={canDecide} />
        ))}
      </ul>
      {canDecide && waiting > 1 && <ConfirmAll questionId={questionId} count={waiting} />}
    </section>
  );
}
