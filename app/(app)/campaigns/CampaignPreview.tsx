import { bodyHtml, fromHeader, merge, type Recipient } from '@/lib/campaign-email';

/**
 * What the email will look like, filled in for one recipient. The body HTML comes from
 * lib/campaign-email.ts, which escapes everything typed before adding its own tags, so it is safe
 * to insert. The CRM's stylesheet styles it here; the sent email carries the same layout inline.
 */
export function CampaignPreview({
  subject,
  preheader,
  body,
  recipient,
  fromName,
  fromEmail,
  footerText,
}: {
  subject: string;
  preheader: string | null;
  body: string;
  recipient: Recipient;
  fromName: string;
  fromEmail: string | null;
  footerText: string | null;
}) {
  return (
    <div className="overflow-hidden rounded-tile border border-line">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-b border-line bg-paper px-4 py-3 text-sm">
        <dt className="text-muted">From</dt>
        <dd className="break-words">{fromHeader(fromName, fromEmail ?? 'not set up yet')}</dd>
        <dt className="text-muted">To</dt>
        <dd>
          {recipient.first_name} {recipient.last_name}
        </dd>
        <dt className="text-muted">Subject</dt>
        <dd className="font-semibold">{merge(subject, recipient)}</dd>
        {preheader && (
          <>
            <dt className="text-muted">Preview</dt>
            <dd className="text-muted">{merge(preheader, recipient)}</dd>
          </>
        )}
      </dl>
      <div className="bg-surface px-6 py-5">
        <div
          className="max-w-prose text-base leading-relaxed [&_a]:text-network [&_a]:underline [&_li]:mb-1.5 [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-6"
          dangerouslySetInnerHTML={{ __html: bodyHtml(merge(body, recipient), false) }}
        />
        <div className="mt-4 border-t border-line pt-4 text-xs leading-relaxed text-muted">
          {footerText ? (
            <p className="mb-2 whitespace-pre-line">{footerText}</p>
          ) : (
            <p className="mb-2 text-iron">The company footer is added here once it is set up.</p>
          )}
          <p>
            You can reply to this email to reach us. Don&apos;t want these emails?{' '}
            <span className="underline">Unsubscribe</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
