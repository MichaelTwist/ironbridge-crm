// morning-digest: Rivet's morning digest for each tenant (lib/morning-digest.ts), emailed to the
// alert address in Settings. Nothing is stored; nothing goes to clients.
//
// Called by pg_cron (app.request_morning_digest) at 06:00 and 07:00 UTC Monday to Friday, with the
// Vault secret 'morning_digest_secret' in the x-digest-secret header. It goes ahead only when it is
// 7am in London, so it runs once whatever the clocks are doing. {"force": true} in the body skips
// the time check (for testing). Deploy with JWT verification off: the shared secret, checked by the
// database, is the gate.
//
// It runs with the service role because no one is signed in at 7am; every query is filtered to
// one tenant. The Home page builds the same digest through the signed-in person's own session.
//
// Secrets (Supabase → Edge Functions → Secrets), shared with weekly-report:
//   RESEND_API_KEY, ALERT_EMAIL_FROM, CRM_URL

import { createClient } from 'npm:@supabase/supabase-js@2';
import { addDays, londonDate, londonToUtc, utcToLondonInput } from '../../../lib/time.ts';
import { buildDigest, type DigestFollowUp } from '../../../lib/morning-digest.ts';
import { digestHtml, digestSubject, digestText } from '../../../lib/morning-digest-email.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const sent = req.headers.get('x-digest-secret') ?? '';
  const { data: allowed } = sent
    ? await db.rpc('check_morning_digest_secret', { p_secret: sent })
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
      results[tenant] = await runTenant(db, tenant, today);
    } catch (e) {
      results[tenant] = `failed: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`;
    }
  }
  return json({ today, results });
});

type Db = ReturnType<typeof createClient>;
type Person = { first_name: string; last_name: string } | null;
const name = (c: Person) => (c ? `${c.first_name} ${c.last_name}` : null);

async function runTenant(db: Db, tenant: string, today: string): Promise<string> {
  const { data: setting } = await db
    .from('alert_setting')
    .select('alert_email, digest_email_on')
    .eq('tenant_id', tenant)
    .maybeSingle();
  const to = setting?.digest_email_on ? setting.alert_email : null;
  if (!to) return 'email off or no address';
  if (!env('RESEND_API_KEY')) return 'no email key';

  const start = londonToUtc(today)!;
  const end = londonToUtc(addDays(today, 1))!;
  const week = addDays(today, 7);
  const [diary, late, quotes, deals, invoices, enquiries] = await Promise.all([
    db
      .from('diary_entry')
      .select('title, starts_at, all_day, kind')
      .eq('tenant_id', tenant)
      .gte('starts_at', start)
      .lt('starts_at', end)
      .order('starts_at')
      .limit(50),
    db
      .from('diary_entry')
      .select('title, starts_at')
      .eq('tenant_id', tenant)
      .in('kind', ['task', 'deadline'])
      .is('done_at', null)
      .lt('starts_at', start)
      .order('starts_at')
      .limit(20),
    db
      .from('sales_document')
      .select(
        'id, ref, title, follow_up_on, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(name), contact:contact!sales_document_tenant_id_contact_id_fkey(first_name, last_name)',
      )
      .eq('tenant_id', tenant)
      .eq('kind', 'quote')
      .eq('status', 'sent')
      .lte('follow_up_on', week)
      .limit(200),
    db
      .from('deal')
      .select(
        'id, title, next_step, next_step_on, value_gbp, organisation:organisation!deal_tenant_id_organisation_id_fkey(name), contact:contact!deal_tenant_id_contact_id_fkey(first_name, last_name)',
      )
      .eq('tenant_id', tenant)
      .in('stage', ['lead', 'qualified', 'proposal', 'negotiation'])
      .is('archived_at', null)
      .lte('next_step_on', week)
      .limit(200),
    db
      .from('sales_document')
      .select(
        'id, ref, due_date, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(name)',
      )
      .eq('tenant_id', tenant)
      .eq('kind', 'invoice')
      .eq('status', 'issued')
      .lt('due_date', today)
      .limit(50),
    db
      .from('enquiry')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenant)
      .eq('status', 'new'),
  ]);
  for (const r of [diary, late, quotes, deals, invoices])
    if (r.error) throw new Error(r.error.message);

  const docIds = [...(quotes.data ?? []), ...(invoices.data ?? [])].map((d) => d.id);
  const totals = new Map<string, { net: number; total: number }>();
  if (docIds.length) {
    const { data } = await db
      .from('sales_document_total')
      .select('document_id, net, total')
      .eq('tenant_id', tenant)
      .in('document_id', docIds);
    for (const t of data ?? [])
      totals.set(t.document_id, { net: Number(t.net ?? 0), total: Number(t.total ?? 0) });
  }

  const followUps: DigestFollowUp[] = [
    ...(quotes.data ?? []).map((q) => ({
      title: `${q.ref ?? 'Quote'}: ${q.title}`,
      company: q.organisation?.name ?? null,
      contactName: name(q.contact),
      due: q.follow_up_on as string,
      what: 'Chase the quote',
      value: totals.get(q.id)?.net ?? 0,
      link: `/books/${q.id}`,
    })),
    ...(deals.data ?? []).map((d) => ({
      title: d.title,
      company: d.organisation?.name ?? null,
      contactName: name(d.contact),
      due: d.next_step_on as string,
      what: d.next_step ?? 'Next step',
      value: Number(d.value_gbp),
      link: `/pipeline/${d.id}`,
    })),
  ];

  const digest = buildDigest({
    today,
    diary: diary.data ?? [],
    lateTasks: late.data ?? [],
    followUps,
    overdueInvoices: (invoices.data ?? []).map((i) => ({
      id: i.id,
      ref: i.ref,
      company: i.organisation?.name ?? null,
      total: totals.get(i.id)?.total ?? 0,
      due_date: i.due_date as string,
    })),
    newEnquiries: enquiries.count ?? 0,
  });

  const hq = env('CRM_URL');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env('ALERT_EMAIL_FROM') || 'IronBridge HQ <onboarding@resend.dev>',
      to: [to],
      subject: digestSubject(digest),
      html: digestHtml(digest, hq),
      text: digestText(digest, hq),
    }),
  });
  return res.ok ? 'emailed' : `email failed (${res.status})`;
}
