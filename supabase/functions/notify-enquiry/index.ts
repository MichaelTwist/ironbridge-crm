// notify-enquiry: sends Mike an email and a WhatsApp alert for a new website enquiry.
//
// Called only by the database trigger app.alert_new_enquiry, with a shared secret header. It runs
// server-side with the service role (never in the web app) because it must read the enquiry
// without a signed-in user and record that the alerts went out (docs/02-SECURITY.md §3).
//
// The trigger sends the Vault secret 'enquiry_alert_secret' in the x-alert-secret header; this
// function asks the database whether it matches, so nobody copies the secret by hand.
// Deploy with JWT verification off (the trigger sends no JWT; the shared secret is the check).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY, ALERT_EMAIL_FROM (default 'IronBridge CRM <onboarding@resend.dev>')   email
//   WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
//   WHATSAPP_TEMPLATE (default new_enquiry), WHATSAPP_TEMPLATE_LANG (default en_GB)    WhatsApp
//   CRM_URL                 e.g. https://crm.example, for the link in the email
// Where alerts go (email address, WhatsApp number, on or off) is set in the CRM's Settings page
// (public.alert_setting). A channel with no secrets or no address is skipped. The WhatsApp alert
// carries only the name and company.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { emailHtml, emailText, whatsappParams } from './message.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const sent = req.headers.get('x-alert-secret') ?? '';
  const { data: allowed } = sent
    ? await db.rpc('check_enquiry_alert_secret', { p_secret: sent })
    : { data: false };
  if (allowed !== true) return new Response('forbidden', { status: 403 });
  let id: unknown;
  try {
    id = (await req.json())?.enquiry_id;
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
    return new Response('bad request', { status: 400 });
  }

  const { data: e, error } = await db
    .from('enquiry')
    .select(
      'id, tenant_id, name, company, email, business_size, message, received_at, alerted_email_at, alerted_whatsapp_at',
    )
    .eq('id', id)
    .maybeSingle();
  if (error || !e) return new Response('not found', { status: 404 });

  const { data: to } = await db
    .from('alert_setting')
    .select('alert_email, whatsapp_number, email_on, whatsapp_on')
    .eq('tenant_id', e.tenant_id)
    .maybeSingle();
  const emailTo = to?.email_on ? to.alert_email : null;
  const whatsappTo = to?.whatsapp_on ? to.whatsapp_number : null;
  const emailFrom = env('ALERT_EMAIL_FROM') || 'IronBridge CRM <onboarding@resend.dev>';
  const crmUrl = env('CRM_URL');
  const update: Record<string, string | null> = {};
  const failures: string[] = [];

  if (!e.alerted_email_at && env('RESEND_API_KEY') && emailTo) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [emailTo],
        reply_to: e.email,
        subject: `New website enquiry: ${e.name}${e.company ? ` (${e.company})` : ''}`.slice(
          0,
          150,
        ),
        html: emailHtml(e, crmUrl),
        text: emailText(e, crmUrl),
      }),
    });
    if (res.ok) update.alerted_email_at = new Date().toISOString();
    else failures.push(`email ${res.status}`);
  }

  if (
    !e.alerted_whatsapp_at &&
    env('WHATSAPP_TOKEN') &&
    env('WHATSAPP_PHONE_NUMBER_ID') &&
    whatsappTo
  ) {
    const res = await fetch(
      `https://graph.facebook.com/v23.0/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: whatsappTo.replace(/[^\d]/g, ''),
          type: 'template',
          template: {
            name: env('WHATSAPP_TEMPLATE') || 'new_enquiry',
            language: { code: env('WHATSAPP_TEMPLATE_LANG') || 'en_GB' },
            components: [
              {
                type: 'body',
                parameters: whatsappParams(e).map((text) => ({ type: 'text', text })),
              },
            ],
          },
        }),
      },
    );
    if (res.ok) update.alerted_whatsapp_at = new Date().toISOString();
    else failures.push(`whatsapp ${res.status}`);
  }

  update.alert_error = failures.length ? failures.join('; ') : null;
  // Recorded as a 'system' change in the audit trail.
  await db.rpc('record_enquiry_alert', {
    p_id: e.id,
    p_email_at: update.alerted_email_at ?? null,
    p_whatsapp_at: update.alerted_whatsapp_at ?? null,
    p_error: update.alert_error,
  });
  return new Response(JSON.stringify({ ok: failures.length === 0 }), {
    status: failures.length ? 502 : 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
