// email-events: Resend's webhook for campaign email. Records deliveries, opens, clicks, bounces
// and spam complaints against the right campaign message, and keeps replies (sent to
// r-<token>@<reply domain>) on the contact's record before forwarding them to a real inbox.
//
// Resend signs every call; the signature is checked with RESEND_WEBHOOK_SECRET before anything
// else (lib/webhook-signature.ts). Deploy with JWT verification off: the signature is the gate.
// It writes only through public.record_email_event(), record_email_reply() and
// record_reply_forward(). Emails that aren't campaign emails (alerts, the Monday report) are
// ignored.
//
// Secrets (Supabase → Edge Functions → Secrets): RESEND_WEBHOOK_SECRET (the endpoint's signing
// secret, whsec_…), RESEND_API_KEY and CRM_URL (shared with the other functions).

import { createClient } from 'npm:@supabase/supabase-js@2';
import { verifyWebhook } from '../../../lib/webhook-signature.ts';
import { fromHeader, tokenFromReplyAddress } from '../../../lib/campaign-email.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const ok = (note: string) => new Response(note, { status: 200 });

const KINDS: Record<string, string> = {
  'email.delivered': 'delivered',
  'email.delivery_delayed': 'delayed',
  'email.opened': 'opened',
  'email.clicked': 'clicked',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  'email.failed': 'failed',
};

type Payload = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    created_at?: string;
    from?: string;
    to?: string[];
    received_for?: string[];
    subject?: string;
    click?: { link?: string; timestamp?: string };
    bounce?: { message?: string; type?: string; subType?: string };
    failed?: { reason?: string };
  };
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const raw = await req.text();
  const signed = await verifyWebhook(
    env('RESEND_WEBHOOK_SECRET'),
    {
      id: req.headers.get('svix-id') ?? req.headers.get('webhook-id'),
      timestamp: req.headers.get('svix-timestamp') ?? req.headers.get('webhook-timestamp'),
      signature: req.headers.get('svix-signature') ?? req.headers.get('webhook-signature'),
    },
    raw,
  );
  if (!signed) return new Response('forbidden', { status: 403 });

  let event: Payload;
  try {
    event = JSON.parse(raw) as Payload;
  } catch {
    return new Response('bad request', { status: 400 });
  }
  const eventId = req.headers.get('svix-id') ?? req.headers.get('webhook-id') ?? '';
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const d = event.data ?? {};

  const kind = KINDS[event.type ?? ''];
  if (kind) {
    if (!d.email_id) return ok('no email id');
    const at = kind === 'clicked' ? (d.click?.timestamp ?? event.created_at) : event.created_at;
    const detail =
      kind === 'bounced'
        ? [d.bounce?.type, d.bounce?.subType, d.bounce?.message].filter(Boolean).join(': ')
        : kind === 'failed'
          ? (d.failed?.reason ?? null)
          : null;
    const { error } = await db.rpc('record_email_event', {
      p_event_id: `${eventId}:${event.type}`,
      p_kind: kind,
      p_provider_id: d.email_id,
      p_at: at ?? null,
      p_url: kind === 'clicked' ? (d.click?.link ?? null) : null,
      p_detail: detail || null,
    });
    // A 500 makes Resend try again later; recording is idempotent.
    return error ? new Response('not recorded', { status: 500 }) : ok('recorded');
  }

  if (event.type === 'email.received') return receiveReply(db, d);
  return ok('ignored');
});

type Db = ReturnType<typeof createClient>;

async function receiveReply(db: Db, d: NonNullable<Payload['data']>): Promise<Response> {
  const token = [...(d.to ?? []), ...(d.received_for ?? [])]
    .map((a) => tokenFromReplyAddress(a))
    .find(Boolean);
  if (!token || !d.email_id) return ok('not a campaign reply');
  const apiKey = env('RESEND_API_KEY');
  if (!apiKey) return new Response('no RESEND_API_KEY', { status: 500 });

  // The webhook carries only the envelope; the content comes from the Received emails API.
  const res = await fetch(
    `https://api.resend.com/emails/receiving/${encodeURIComponent(d.email_id)}`,
    {
      headers: { Authorization: `Bearer ${apiKey}` },
    },
  );
  if (!res.ok) return new Response('could not fetch the reply', { status: 500 });
  const mail = (await res.json()) as {
    from?: string;
    subject?: string;
    text?: string | null;
    html?: string | null;
    created_at?: string;
  };
  const body = (mail.text ?? htmlToText(mail.html ?? '')).slice(0, 50000);
  const from = mail.from ?? d.from ?? '';

  const { data, error } = await db.rpc('record_email_reply', {
    p_token: token,
    p_provider_id: d.email_id,
    p_from: from,
    p_subject: mail.subject ?? d.subject ?? null,
    p_body: body,
    p_at: mail.created_at ?? d.created_at ?? null,
  });
  if (error) return new Response('not recorded', { status: 500 });
  const row = (data as Record<string, string | null>[] | null)?.[0];
  // Unknown token, or a retry of a reply already kept.
  if (!row?.reply_id) return ok('nothing new');
  if (!row.forward_to || !row.from_email) {
    await db.rpc('record_reply_forward', {
      p_reply: row.reply_id,
      p_ok: false,
      p_error: 'no forwarding address',
    });
    return ok('kept');
  }

  const crm = env('CRM_URL').replace(/\/$/, '');
  const link = crm && row.contact_id ? `${crm}/contacts/${row.contact_id}` : '';
  const fwd = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `reply-forward-${row.reply_id}`,
    },
    body: JSON.stringify({
      from: fromHeader(`${row.contact_name ?? 'Reply'} via IronBridge CRM`, row.from_email),
      to: [row.forward_to],
      reply_to: from || undefined,
      subject: mail.subject ?? `Reply to ${row.campaign_name ?? 'your campaign'}`,
      text: [
        `${row.contact_name ?? 'Someone'} replied to the campaign "${row.campaign_name ?? ''}".`,
        'Reply to this email to answer them directly.',
        link ? `On their CRM record: ${link}` : '',
        '',
        '----------',
        body,
      ].join('\n'),
    }),
  });
  await db.rpc('record_reply_forward', {
    p_reply: row.reply_id,
    p_ok: fwd.ok,
    p_error: fwd.ok ? null : `forward failed (${fwd.status})`,
  });
  return ok('kept');
}

/** A rough plain-text version of an HTML email, for replies sent without a text part. */
function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
