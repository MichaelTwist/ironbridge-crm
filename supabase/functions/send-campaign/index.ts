// send-campaign: sends queued campaign emails through Resend.
//
// Called by the database (app.request_campaign_send) when a campaign is queued and every minute
// while anything is waiting, with the Vault secret 'campaign_send_secret' in the
// x-campaign-secret header. Deploy with JWT verification off: the shared secret, checked by the
// database, is the gate.
//
// It runs with the service role because it works on behalf of whoever queued the campaign, after
// they have gone. It reads and writes only through public.claim_campaign_messages() and
// public.record_campaign_sends(); the email itself is lib/campaign-email.ts, the same code as the
// CRM's preview. Each run sends up to 500 emails, 100 per Resend batch call.
//
// Secrets (Supabase → Edge Functions → Secrets): RESEND_API_KEY and CRM_URL (shared with the
// other functions).

import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  fromHeader,
  oneClickUnsubscribeUrl,
  renderCampaignEmail,
  replyAddress,
  unsubscribeUrl,
} from '../../../lib/campaign-email.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const BATCH = 100;
const ROUNDS = 5;

type Claimed = {
  message_id: string;
  tenant_id: string;
  campaign_id: string;
  token: string;
  email: string;
  first_name: string;
  last_name: string;
  organisation: string | null;
  subject: string;
  preheader: string | null;
  body: string;
  from_name: string;
  from_email: string;
  reply_domain: string;
  footer_text: string;
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const sent = req.headers.get('x-campaign-secret') ?? '';
  const { data: allowed } = sent
    ? await db.rpc('check_campaign_secret', { p_secret: sent })
    : { data: false };
  if (allowed !== true) return new Response('forbidden', { status: 403 });

  const apiKey = env('RESEND_API_KEY');
  const crmUrl = env('CRM_URL').replace(/\/$/, '');
  // Without these nothing is claimed, so the queue simply waits until they are set.
  if (!apiKey || !/^https:\/\//.test(crmUrl)) return json({ waiting: 'RESEND_API_KEY or CRM_URL' });

  let total = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await db.rpc('claim_campaign_messages', { p_limit: BATCH });
    if (error) return json({ error: 'claim failed', sent: total }, 500);
    const batch = (data ?? []) as Claimed[];
    if (!batch.length) break;
    const results = await sendBatch(batch, apiKey, crmUrl);
    const { error: rErr } = await db.rpc('record_campaign_sends', { p_results: results });
    if (rErr) return json({ error: 'record failed', sent: total }, 500);
    total += results.filter((r) => r.provider_id).length;
    if (batch.length < BATCH) break;
  }
  return json({ sent: total });
});

type Result = { id: string; provider_id: string | null; error: string | null };

async function sendBatch(batch: Claimed[], apiKey: string, crmUrl: string): Promise<Result[]> {
  const emails = batch.map((m) => {
    const email = renderCampaignEmail({
      subject: m.subject,
      preheader: m.preheader,
      body: m.body,
      recipient: { first_name: m.first_name, last_name: m.last_name, organisation: m.organisation },
      footerText: m.footer_text,
      unsubscribeUrl: unsubscribeUrl(crmUrl, m.token),
      logoUrl: `${crmUrl}/brand/ironbridge-logo-light.png`,
    });
    return {
      from: fromHeader(m.from_name, m.from_email),
      to: [m.email],
      reply_to: replyAddress(m.reply_domain, m.token),
      subject: email.subject,
      html: email.html,
      text: email.text,
      headers: {
        'List-Unsubscribe': `<${oneClickUnsubscribeUrl(crmUrl, m.token)}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      tags: [{ name: 'campaign', value: m.campaign_id }],
    };
  });

  let res: Response;
  try {
    res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        // The same messages are never sent twice, even if this call is retried.
        'Idempotency-Key': `campaign-${batch[0]!.message_id}-${batch.length}`,
      },
      body: JSON.stringify(emails),
    });
  } catch {
    return batch.map((m) => ({
      id: m.message_id,
      provider_id: null,
      error: 'could not reach Resend',
    }));
  }
  if (!res.ok) {
    let detail = '';
    try {
      detail = String((await res.json())?.message ?? '').slice(0, 300);
    } catch {
      // No readable body.
    }
    const error = `Resend ${res.status}${detail ? `: ${detail}` : ''}`;
    return batch.map((m) => ({ id: m.message_id, provider_id: null, error }));
  }
  const body = (await res.json()) as { data?: { id: string }[] };
  return batch.map((m, i) => {
    const id = body.data?.[i]?.id ?? null;
    return { id: m.message_id, provider_id: id, error: id ? null : 'no id returned' };
  });
}
