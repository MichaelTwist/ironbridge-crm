import Link from 'next/link';
import {
  Badge,
  ButtonLink,
  Empty,
  fieldClass,
  linkClass,
  PageHeader,
  quietButton,
} from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { ilikeTerm, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Contacts · IronBridge CRM' };

export default async function ContactsPage({ searchParams }: Props) {
  const session = await requireSession('/contacts');
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q : '';
  const archived = params.archived === '1';

  const supabase = await supabaseServer();
  let query = supabase
    .from('contact')
    .select(
      'id, first_name, last_name, job_title, email, do_not_contact, organisation:organisation!contact_tenant_id_organisation_id_fkey(id, name)',
    )
    .order('last_name')
    .order('first_name')
    .limit(500);
  query = archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null);
  if (q) {
    const t = ilikeTerm(q);
    query = query.or(
      `first_name.ilike.${t},last_name.ilike.${t},email.ilike.${t},job_title.ilike.${t}`,
    );
  }
  const contacts = must(await query, 'contacts');

  return (
    <>
      <PageHeader
        title={archived ? 'Archived contacts' : 'Contacts'}
        actions={session.canWrite && <ButtonLink href="/contacts/new">Add contact</ButtonLink>}
      />
      <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="text-sm font-medium">
            Search by name, email or job title
          </label>
          <input id="q" name="q" defaultValue={q} className={fieldClass} />
        </div>
        {archived && <input type="hidden" name="archived" value="1" />}
        <button type="submit" className={quietButton}>
          Search
        </button>
      </form>
      <div className="overflow-x-auto rounded-panel border border-line bg-surface">
        {contacts.length === 0 ? (
          <Empty>No contacts found.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Organisation</th>
                <th className="px-4 py-3">Job title</th>
                <th className="px-4 py-3">Email</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link className={linkClass} href={`/contacts/${c.id}`}>
                      {c.first_name} {c.last_name}
                    </Link>{' '}
                    {c.do_not_contact && <Badge tone="do_not_contact">Do not contact</Badge>}
                  </td>
                  <td className="px-4 py-3">
                    {c.organisation && (
                      <Link className={linkClass} href={`/organisations/${c.organisation.id}`}>
                        {c.organisation.name}
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">{c.job_title}</td>
                  <td className="px-4 py-3">{c.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-4 text-sm">
        <Link className={linkClass} href={archived ? '/contacts' : '/contacts?archived=1'}>
          {archived ? 'Back to current contacts' : 'Show archived contacts'}
        </Link>
      </p>
    </>
  );
}
