import 'server-only';
import { loadFollowUps } from '@/lib/data/follow-ups';
import { buildDigest, type Digest } from '@/lib/morning-digest';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, londonToUtc } from '@/lib/time';

/**
 * Today's digest for the signed-in person, read through their own session so access rules
 * apply (someone without Books access simply sees no invoices). The 7am email builds the same
 * digest in the morning-digest Edge Function.
 */
export async function loadMorningDigest(today: string): Promise<Digest> {
  const db = await supabaseServer();
  const start = londonToUtc(today)!;
  const end = londonToUtc(addDays(today, 1))!;
  const [diary, late, followUps, invoices, enquiries] = await Promise.all([
    db
      .from('diary_entry')
      .select('title, starts_at, all_day, kind')
      .gte('starts_at', start)
      .lt('starts_at', end)
      .order('starts_at')
      .limit(50),
    db
      .from('diary_entry')
      .select('title, starts_at')
      .in('kind', ['task', 'deadline'])
      .is('done_at', null)
      .lt('starts_at', start)
      .order('starts_at')
      .limit(20),
    loadFollowUps(db, today),
    db
      .from('sales_document')
      .select(
        'id, ref, due_date, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(name)',
      )
      .eq('kind', 'invoice')
      .eq('status', 'issued')
      .lt('due_date', today)
      .limit(50),
    db.from('enquiry').select('id', { count: 'exact', head: true }).eq('status', 'new'),
  ]);
  const owed = invoices.data ?? [];
  const totals = new Map<string, number>();
  if (owed.length) {
    const { data } = await db
      .from('sales_document_total')
      .select('document_id, total')
      .in(
        'document_id',
        owed.map((i) => i.id),
      );
    for (const t of data ?? []) if (t.document_id) totals.set(t.document_id, Number(t.total ?? 0));
  }
  return buildDigest({
    today,
    diary: diary.data ?? [],
    lateTasks: late.data ?? [],
    followUps,
    overdueInvoices: owed.map((i) => ({
      id: i.id,
      ref: i.ref,
      company: i.organisation?.name ?? null,
      total: totals.get(i.id) ?? 0,
      due_date: i.due_date as string,
    })),
    newEnquiries: enquiries.count ?? 0,
  });
}
