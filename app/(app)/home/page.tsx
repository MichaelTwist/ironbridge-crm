import Link from 'next/link';
import { DIARY_SELECT, DiaryList, type DiaryRow } from '@/components/DiaryList';
import { MorningDigest } from '@/components/MorningDigest';
import { loadMorningDigest } from '@/lib/data/morning-digest';
import { Badge, ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { addDays, formatPlainDate, londonDate, londonToUtc } from '@/lib/time';

export const metadata = { title: 'Home · IronBridge HQ' };

export default async function HomePage() {
  const session = await requireSession('/home');
  const today = londonDate(new Date().toISOString());
  const supabase = await supabaseServer();
  const [digest, diary, overdue, active, enquiries, recent, marketing] = await Promise.all([
    loadMorningDigest(today),
    supabase
      .from('diary_entry')
      .select(DIARY_SELECT)
      .gte('starts_at', londonToUtc(today)!)
      .lt('starts_at', londonToUtc(addDays(today, 7))!)
      .order('starts_at')
      .limit(100),
    supabase
      .from('diary_entry')
      .select(DIARY_SELECT)
      .in('kind', ['task', 'deadline'])
      .is('done_at', null)
      .lt('starts_at', londonToUtc(today)!)
      .order('starts_at')
      .limit(50),
    supabase
      .from('engagement')
      .select(
        'id, ref, title, status, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name)',
      )
      .in('status', ['active', 'proposed'])
      .is('archived_at', null)
      .order('ref', { ascending: false })
      .limit(20),
    supabase.from('enquiry').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    supabase
      .from('contact')
      .select('id, first_name, last_name, updated_at')
      .is('archived_at', null)
      .order('updated_at', { ascending: false })
      .limit(6),
    supabase
      .from('marketing_item')
      .select(
        'id, ref, title, due_on, status, plan:marketing_plan!marketing_item_tenant_id_plan_id_fkey(archived_at)',
      )
      .not('status', 'in', '(done,dropped)')
      .lte('due_on', addDays(today, 6))
      .order('due_on')
      .limit(30),
  ]);
  const marketingDue = must(marketing, 'marketing').filter((m) => !m.plan?.archived_at);
  const week = must(diary, 'diary') as unknown as DiaryRow[];
  const late = must(overdue, 'tasks') as unknown as DiaryRow[];
  const work = must(active, 'engagements');
  const people = must(recent, 'contacts');
  if (enquiries.error) throw new Error('Could not load enquiries');
  const newEnquiries = enquiries.count ?? 0;

  return (
    <>
      <PageHeader
        title={`Hello, ${session.displayName.split(' ')[0]}`}
        actions={session.canWrite && <ButtonLink href="/diary/new">Add to diary</ButtonLink>}
      />
      <MorningDigest digest={digest} />
      {newEnquiries > 0 && (
        <p className="mb-6 rounded-tile bg-network-soft px-4 py-3 text-network">
          <Link className="font-semibold underline underline-offset-4" href="/enquiries">
            {newEnquiries} new website {newEnquiries === 1 ? 'enquiry' : 'enquiries'}
          </Link>{' '}
          waiting.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          {late.length > 0 && (
            <Panel title="Overdue">
              <DiaryList rows={late} canWrite={session.canWrite} />
            </Panel>
          )}
          <Panel
            title="Next 7 days"
            actions={
              <Link className={`${linkClass} text-sm`} href="/diary">
                Open diary
              </Link>
            }
          >
            <DiaryList
              rows={week}
              canWrite={session.canWrite}
              empty="Nothing in the next 7 days."
            />
          </Panel>
        </div>
        <div className="space-y-6">
          {marketingDue.length > 0 && (
            <Panel
              title="Marketing this week"
              actions={
                <Link className={`${linkClass} text-sm`} href="/marketing">
                  Plan
                </Link>
              }
            >
              <ul className="divide-y divide-line text-sm">
                {marketingDue.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                    <Link className={linkClass} href={`/marketing/items/${m.id}`}>
                      {m.ref} {m.title}
                    </Link>
                    <span
                      className={`whitespace-nowrap ${m.due_on! < today ? 'font-semibold text-iron' : 'text-muted'}`}
                    >
                      {m.due_on! < today ? 'Late' : formatPlainDate(m.due_on!)}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel
            title="Live engagements"
            actions={
              <Link className={`${linkClass} text-sm`} href="/engagements">
                All
              </Link>
            }
          >
            {work.length === 0 ? (
              <Empty>No active or proposed engagements.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {work.map((e) => (
                  <li key={e.id} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link className={`${linkClass} font-medium`} href={`/engagements/${e.id}`}>
                        {e.ref} {e.title}
                      </Link>
                      <Badge tone={e.status}>{label(e.status)}</Badge>
                    </div>
                    {e.organisation && (
                      <Link
                        className={`${linkClass} text-sm`}
                        href={`/organisations/${e.organisation.id}`}
                      >
                        {e.organisation.name}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Recently updated contacts">
            {people.length === 0 ? (
              <Empty>No contacts yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {people.map((c) => (
                  <li key={c.id} className="py-2">
                    <Link className={linkClass} href={`/contacts/${c.id}`}>
                      {c.first_name} {c.last_name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
