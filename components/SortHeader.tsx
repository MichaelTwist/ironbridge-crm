import Link from 'next/link';
import { sortHref, type Sort } from '@/lib/sort';

type Params = Record<string, string | string[] | undefined>;

/** A column heading that sorts the table when clicked (a link, so it works without JavaScript). */
export function SortHeader<K extends string>({
  label,
  column,
  sort,
  path,
  params,
  align = 'left',
}: {
  label: string;
  column: K;
  sort: Sort<K>;
  path: string;
  params: Params;
  align?: 'left' | 'right';
}) {
  const active = sort.key === column;
  const arrow = active ? (sort.dir === 'asc' ? '▲' : '▼') : '';
  return (
    <th
      scope="col"
      className={`px-4 py-3 ${align === 'right' ? 'text-right' : ''}`}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <Link
        href={sortHref(path, params, sort, column)}
        className={`inline-flex min-h-11 items-center gap-1 uppercase hover:text-charcoal ${active ? 'text-charcoal' : ''}`}
      >
        {label}
        <span aria-hidden="true" className="w-3 text-[10px]">
          {arrow}
        </span>
        <span className="sr-only">
          {active
            ? `, sorted ${sort.dir === 'asc' ? 'ascending' : 'descending'}. Click to reverse.`
            : ', click to sort'}
        </span>
      </Link>
    </th>
  );
}
