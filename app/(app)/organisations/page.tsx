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
import { SortHeader } from '@/components/SortHeader';
import { requireSession } from '@/lib/auth/session';
import { ilikeTerm, must } from '@/lib/data/db';
import { label, ORGANISATION_KINDS } from '@/lib/schemas';
import { parseSort, sortRows } from '@/lib/sort';
import { supabaseServer } from '@/lib/supabase/server';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Organisations · IronBridge CRM' };

const PATH = '/organisations';
const COLUMNS = ['name', 'kind', 'sector'] as const;

export default async function OrganisationsPage({ searchParams }: Props) {
  const session = await requireSession('/organisations');
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q : '';
  const kind =
    typeof params.kind === 'string' &&
    (ORGANISATION_KINDS as readonly string[]).includes(params.kind)
      ? params.kind
      : '';
  const archived = params.archived === '1';

  const supabase = await supabaseServer();
  let query = supabase
    .from('organisation')
    .select('id, name, kind, sector, website, archived_at')
    .order('name')
    .limit(500);
  query = archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null);
  if (q) query = query.ilike('name', ilikeTerm(q));
  if (kind) query = query.eq('kind', kind);
  const sort = parseSort(params, COLUMNS, { key: 'name', dir: 'asc' });
  const orgs = sortRows(must(await query, 'organisations'), sort, (o, key) =>
    key === 'kind' ? label(o.kind) : o[key],
  );

  return (
    <>
      <PageHeader
        title={archived ? 'Archived organisations' : 'Organisations'}
        actions={
          session.canWrite && <ButtonLink href="/organisations/new">Add organisation</ButtonLink>
        }
      />
      <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="text-sm font-medium">
            Search by name
          </label>
          <input id="q" name="q" defaultValue={q} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="kind" className="text-sm font-medium">
            Type
          </label>
          <select id="kind" name="kind" defaultValue={kind} className={fieldClass}>
            <option value="">All types</option>
            {ORGANISATION_KINDS.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </div>
        {archived && <input type="hidden" name="archived" value="1" />}
        <button type="submit" className={quietButton}>
          Filter
        </button>
      </form>
      <div className="overflow-x-auto rounded-panel border border-line bg-surface">
        {orgs.length === 0 ? (
          <Empty>No organisations found.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <SortHeader label="Name" column="name" sort={sort} path={PATH} params={params} />
                <SortHeader label="Type" column="kind" sort={sort} path={PATH} params={params} />
                <SortHeader
                  label="Sector"
                  column="sector"
                  sort={sort}
                  path={PATH}
                  params={params}
                />
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link className={linkClass} href={`/organisations/${o.id}`}>
                      {o.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={o.kind}>{label(o.kind)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-muted">{o.sector}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-4 text-sm">
        <Link
          className={linkClass}
          href={archived ? '/organisations' : '/organisations?archived=1'}
        >
          {archived ? 'Back to current organisations' : 'Show archived organisations'}
        </Link>
      </p>
    </>
  );
}
