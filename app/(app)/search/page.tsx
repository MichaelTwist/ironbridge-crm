import Link from 'next/link';
import { Badge, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { ilikeTerm, must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate } from '@/lib/time';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Search · IronBridge CRM' };

type Hit = { href: string; title: string; detail?: string | null; tone?: string; badge?: string };

/** One search box for everything: organisations, people, engagements, diary and enquiries. */
export default async function SearchPage({ searchParams }: Props) {
  await requireSession('/search');
  const raw = (await searchParams).q;
  const q = typeof raw === 'string' ? raw.trim().slice(0, 100) : '';
  const groups: [string, Hit[]][] = [];

  if (q.length >= 2) {
    const t = ilikeTerm(q);
    const supabase = await supabaseServer();
    const [orgs, people, engagements, diary, enquiries] = await Promise.all([
      supabase
        .from('organisation')
        .select('id, name, kind, sector')
        .or(`name.ilike.${t},sector.ilike.${t},email.ilike.${t},postcode.ilike.${t}`)
        .order('name')
        .limit(20),
      supabase
        .from('contact')
        .select(
          'id, first_name, last_name, job_title, email, organisation:organisation!contact_tenant_id_organisation_id_fkey(name)',
        )
        .or(
          `first_name.ilike.${t},last_name.ilike.${t},email.ilike.${t},job_title.ilike.${t},mobile.ilike.${t}`,
        )
        .order('last_name')
        .limit(20),
      supabase
        .from('engagement')
        .select('id, ref, title, status')
        .or(`ref.ilike.${t},title.ilike.${t},summary.ilike.${t}`)
        .order('ref', { ascending: false })
        .limit(20),
      supabase
        .from('diary_entry')
        .select('id, title, kind, starts_at')
        .or(`title.ilike.${t},location.ilike.${t},details.ilike.${t}`)
        .order('starts_at', { ascending: false })
        .limit(20),
      supabase
        .from('enquiry')
        .select('id, name, company, status, received_at')
        .or(`name.ilike.${t},company.ilike.${t},email.ilike.${t},message.ilike.${t}`)
        .order('received_at', { ascending: false })
        .limit(20),
    ]);
    groups.push(
      [
        'Organisations',
        must(orgs, 'organisations').map((o) => ({
          href: `/organisations/${o.id}`,
          title: o.name,
          detail: o.sector,
          tone: o.kind,
          badge: label(o.kind),
        })),
      ],
      [
        'People',
        (
          must(people, 'contacts') as unknown as {
            id: string;
            first_name: string;
            last_name: string;
            job_title: string | null;
            organisation: { name: string } | null;
          }[]
        ).map((c) => ({
          href: `/contacts/${c.id}`,
          title: `${c.first_name} ${c.last_name}`,
          detail: [c.job_title, c.organisation?.name].filter(Boolean).join(', '),
        })),
      ],
      [
        'Engagements',
        must(engagements, 'engagements').map((e) => ({
          href: `/engagements/${e.id}`,
          title: `${e.ref} ${e.title}`,
          tone: e.status,
          badge: label(e.status),
        })),
      ],
      [
        'Diary',
        must(diary, 'diary').map((d) => ({
          href: `/diary/${d.id}`,
          title: d.title,
          detail: formatDate(d.starts_at),
          tone: d.kind,
          badge: label(d.kind),
        })),
      ],
      [
        'Enquiries',
        must(enquiries, 'enquiries').map((e) => ({
          href: `/enquiries/${e.id}`,
          title: e.company ? `${e.name} (${e.company})` : e.name,
          detail: formatDate(e.received_at),
          tone: e.status,
          badge: label(e.status),
        })),
      ],
    );
  }
  const found = groups.filter(([, hits]) => hits.length > 0);

  return (
    <>
      <PageHeader title="Search" />
      <form action="/search" role="search" className="mb-6 flex max-w-2xl gap-2">
        <label htmlFor="search-page-q" className="sr-only">
          Search everything
        </label>
        <input
          id="search-page-q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Name, company, ENG number, email..."
          className="min-h-11 w-full rounded-tile border border-line bg-surface px-3"
          autoFocus
        />
        <button
          type="submit"
          className="min-h-11 rounded-full bg-network px-5 font-semibold text-on-accent"
        >
          Search
        </button>
      </form>
      {q.length < 2 ? (
        <p className="text-muted">Type at least two letters.</p>
      ) : found.length === 0 ? (
        <div className="rounded-panel border border-line bg-surface">
          <Empty>Nothing matches &ldquo;{q}&rdquo;.</Empty>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {found.map(([title, hits]) => (
            <Panel key={title} title={`${title} (${hits.length})`}>
              <ul className="divide-y divide-line">
                {hits.map((h) => (
                  <li
                    key={h.href}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span>
                      <Link className={`${linkClass} font-medium`} href={h.href}>
                        {h.title}
                      </Link>
                      {h.detail && <span className="text-sm text-muted"> · {h.detail}</span>}
                    </span>
                    {h.badge && <Badge tone={h.tone ?? ''}>{h.badge}</Badge>}
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
