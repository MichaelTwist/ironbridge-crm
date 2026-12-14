import 'server-only';
import type { FollowUp } from '@/lib/follow-ups';
import type { supabaseServer } from '@/lib/supabase/server';
import { addDays } from '@/lib/time';

type Db = Awaited<ReturnType<typeof supabaseServer>>;

/**
 * Sent quotes with a follow-up date, and open deals with a next step, due up to a week from
 * `today` (overdue ones included). Read through the person's own session, so access rules apply.
 */
export async function loadFollowUps(db: Db, today: string): Promise<FollowUp[]> {
  const until = addDays(today, 7);
  const [quotes, deals] = await Promise.all([
    db
      .from('sales_document')
      .select(
        'id, ref, title, follow_up_on, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(name), contact:contact!sales_document_tenant_id_contact_id_fkey(id, first_name, last_name, email), sales_line(net)',
      )
      .eq('kind', 'quote')
      .eq('status', 'sent')
      .not('follow_up_on', 'is', null)
      .lte('follow_up_on', until)
      .limit(200),
    db
      .from('deal')
      .select(
        'id, title, next_step, next_step_on, value_gbp, organisation:organisation!deal_tenant_id_organisation_id_fkey(name), contact:contact!deal_tenant_id_contact_id_fkey(id, first_name, last_name, email)',
      )
      .in('stage', ['lead', 'qualified', 'proposal', 'negotiation'])
      .is('archived_at', null)
      .not('next_step_on', 'is', null)
      .lte('next_step_on', until)
      .limit(200),
  ]);
  const name = (c: { first_name: string; last_name: string } | null) =>
    c ? `${c.first_name} ${c.last_name}` : null;
  return [
    ...(quotes.data ?? []).map((q) => ({
      kind: 'quote' as const,
      id: q.id,
      title: `${q.ref ?? 'Quote'}: ${q.title}`,
      company: q.organisation?.name ?? null,
      contactId: q.contact?.id ?? null,
      contactName: name(q.contact),
      contactEmail: q.contact?.email ?? null,
      due: q.follow_up_on as string,
      what: 'Chase the quote',
      value: (q.sales_line ?? []).reduce((s, l) => s + Number(l.net), 0),
      link: `/books/${q.id}`,
    })),
    ...(deals.data ?? []).map((d) => ({
      kind: 'deal' as const,
      id: d.id,
      title: d.title,
      company: d.organisation?.name ?? null,
      contactId: d.contact?.id ?? null,
      contactName: name(d.contact),
      contactEmail: d.contact?.email ?? null,
      due: d.next_step_on as string,
      what: d.next_step ?? 'Next step',
      value: Number(d.value_gbp),
      link: `/pipeline/${d.id}`,
    })),
  ];
}
