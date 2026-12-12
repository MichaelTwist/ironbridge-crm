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
import { formatGbp } from '@/lib/money';
import { ENGAGEMENT_STATUSES, label } from '@/lib/schemas';
import { parseSort, sortRows } from '@/lib/sort';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate } from '@/lib/time';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Engagements · IronBridge CRM' };

const PATH = '/engagements';
const COLUMNS = ['ref', 'title', 'client', 'status', 'start_date', 'value_gbp'] as const;

export default async function EngagementsPage({ searchParams }: Props) {
  const session = await requireSession('/engagements');
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q : '';
  const status =
    typeof params.status === 'string' &&
    (ENGAGEMENT_STATUSES as readonly string[]).includes(params.status)
      ? params.status
      : '';
  const archived = params.archived === '1';

  const supabase = await supabaseServer();
  let query = supabase
    .from('engagement')
    .select(
      'id, ref, title, status, start_date, end_date, value_gbp, organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name)',
    )
    .order('ref', { ascending: false })
    .limit(500);
  query = archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null);
  if (q) {
    const t = ilikeTerm(q);
    query = query.or(`title.ilike.${t},ref.ilike.${t}`);
  }
  if (status) query = query.eq('status', status);
  const sort = parseSort(params, COLUMNS, { key: 'ref', dir: 'desc' });
  const rows = sortRows(must(await query, 'engagements'), sort, (e, key) =>
    key === 'client'
      ? e.organisation?.name
      : key === 'status'
        ? label(e.status)
        : key === 'value_gbp'
          ? e.value_gbp === null
            ? null
            : Number(e.value_gbp)
          : e[key],
  );

  return (
    <>
      <PageHeader
        title={archived ? 'Archived engagements' : 'Engagements'}
        actions={
          session.canWrite && <ButtonLink href="/engagements/new">New engagement</ButtonLink>
        }
      />
      <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="text-sm font-medium">
            Search by title or number
          </label>
          <input id="q" name="q" defaultValue={q} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="status" className="text-sm font-medium">
            Status
          </label>
          <select id="status" name="status" defaultValue={status} className={fieldClass}>
            <option value="">All statuses</option>
            {ENGAGEMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {label(s)}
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
        {rows.length === 0 ? (
          <Empty>No engagements found.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <SortHeader label="Number" column="ref" sort={sort} path={PATH} params={params} />
                <SortHeader label="Title" column="title" sort={sort} path={PATH} params={params} />
                <SortHeader
                  label="Client"
                  column="client"
                  sort={sort}
                  path={PATH}
                  params={params}
                />
                <SortHeader
                  label="Status"
                  column="status"
                  sort={sort}
                  path={PATH}
                  params={params}
                />
                <SortHeader
                  label="Start"
                  column="start_date"
                  sort={sort}
                  path={PATH}
                  params={params}
                />
                <SortHeader
                  label="Value"
                  column="value_gbp"
                  sort={sort}
                  path={PATH}
                  params={params}
                  align="right"
                />
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    <Link className={linkClass} href={`/engagements/${e.id}`}>
                      {e.ref}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link className={linkClass} href={`/engagements/${e.id}`}>
                      {e.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {e.organisation && (
                      <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
                        {e.organisation.name}
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={e.status}>{label(e.status)}</Badge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">
                    {e.start_date && formatPlainDate(e.start_date)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {formatGbp(e.value_gbp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-4 text-sm">
        <Link className={linkClass} href={archived ? '/engagements' : '/engagements?archived=1'}>
          {archived ? 'Back to current engagements' : 'Show archived engagements'}
        </Link>
      </p>
    </>
  );
}
