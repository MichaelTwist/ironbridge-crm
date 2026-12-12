// weekly-report: builds the Monday progress report for each tenant, keeps it in
// public.weekly_report and emails it to the alert address in Settings.
//
// Called by pg_cron (app.request_weekly_report) at 06:00 and 07:00 UTC on Mondays, with the Vault
// secret 'weekly_report_secret' in the x-report-secret header. It goes ahead only when it is 7am
// in London, so it runs once whatever the clocks are doing. {"force": true} in the body skips the
// time check and sends again (for testing). Deploy with JWT verification off: the shared secret,
// checked by the database, is the gate.
//
// It runs with the service role because no one is signed in at 7am; every query is filtered to
// one tenant. The report itself is lib/weekly-report.ts, the same code the CRM's preview uses.
//
// Secrets (Supabase → Edge Functions → Secrets), shared with notify-enquiry:
//   RESEND_API_KEY, ALERT_EMAIL_FROM (default 'IronBridge CRM <onboarding@resend.dev>'), CRM_URL

import { createClient } from 'npm:@supabase/supabase-js@2';
import { londonDate, utcToLondonInput } from '../../../lib/time.ts';
import {
  buildWeeklyReport,
  ENGAGEMENT_SELECT,
  LINK_SELECT,
  reportInputs,
  TASK_SELECT,
  type EngagementRow,
  type LinkRow,
  type TaskRow,
} from '../../../lib/weekly-report.ts';
import { reportHtml, reportSubject, reportText } from '../../../lib/weekly-report-email.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const sent = req.headers.get('x-report-secret') ?? '';
  const { data: allowed } = sent
    ? await db.rpc('check_weekly_report_secret', { p_secret: sent })
    : { data: false };
  if (allowed !== true) return new Response('forbidden', { status: 403 });

  let force = false;
  try {
    force = (await req.json())?.force === true;
  } catch {
    // An empty body is fine.
  }
  const now = new Date().toISOString();
  if (!force && utcToLondonInput(now).slice(11, 13) !== '07') {
    return json({ skipped: 'not 7am in London' });
  }
  const today = londonDate(now);

  const { data: tenants, error: tErr } = await db.from('tenant').select('id');
  if (tErr) return json({ error: 'tenants' }, 500);

  const results: Record<string, string> = {};
  for (const { id: tenant } of tenants ?? []) {
    try {
      results[tenant] = await runTenant(db, tenant, today, force);
    } catch (e) {
      results[tenant] = `failed: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`;
    }
  }
  return json({ today, results });
});

type Db = ReturnType<typeof createClient>;

async function runTenant(db: Db, tenant: string, today: string, force: boolean): Promise<string> {
  const [engs, tasks, links, days, setting] = await Promise.all([
    db
      .from('engagement')
      .select(ENGAGEMENT_SELECT)
      .eq('tenant_id', tenant)
      .eq('status', 'active')
      .is('archived_at', null),
    db.from('programme_task').select(TASK_SELECT).eq('tenant_id', tenant),
    db.from('programme_link').select(LINK_SELECT).eq('tenant_id', tenant),
    db.from('non_working_day').select('day').eq('tenant_id', tenant),
    db
      .from('alert_setting')
      .select('alert_email, report_email_on')
      .eq('tenant_id', tenant)
      .maybeSingle(),
  ]);
  for (const r of [engs, tasks, links, days]) if (r.error) throw new Error(r.error.message);

  const report = buildWeeklyReport(
    today,
    reportInputs(engs.data as EngagementRow[], tasks.data as TaskRow[], links.data as LinkRow[]),
    (days.data as { day: string }[]).map((d) => d.day),
  );

  const { data: existing } = await db
    .from('weekly_report')
    .select('emailed_at')
    .eq('tenant_id', tenant)
    .eq('week_start', report.weekStart)
    .maybeSingle();
  if (existing?.emailed_at && !force) return 'already sent this week';

  const { data: id, error: rErr } = await db.rpc('record_weekly_report', {
    p_tenant: tenant,
    p_week_start: report.weekStart,
    p_report_date: report.today,
    p_report: report,
    p_red: report.counts.red,
    p_amber: report.counts.amber,
    p_green: report.counts.green,
  });
  if (rErr || !id) throw new Error('could not store the report');

  const to = setting.data?.report_email_on ? setting.data.alert_email : null;
  if (!to) return 'stored; email off or no address';
  if (!env('RESEND_API_KEY')) {
    await db.rpc('record_weekly_report_email', {
      p_id: id,
      p_emailed_at: null,
      p_emailed_to: null,
      p_error: 'RESEND_API_KEY is not set',
    });
    return 'stored; no email key';
  }

  const crmUrl = env('CRM_URL');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env('ALERT_EMAIL_FROM') || 'IronBridge CRM <onboarding@resend.dev>',
      to: [to],
      subject: reportSubject(report),
      html: reportHtml(report, crmUrl, id),
      text: reportText(report, crmUrl, id),
    }),
  });
  await db.rpc('record_weekly_report_email', {
    p_id: id,
    p_emailed_at: res.ok ? new Date().toISOString() : null,
    p_emailed_to: res.ok ? to : null,
    p_error: res.ok ? null : `email ${res.status}`,
  });
  return res.ok ? 'stored and emailed' : `stored; email failed (${res.status})`;
}
