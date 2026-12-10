/**
 * Click-to-sort tables. The sort lives in the address (?sort=name&dir=desc), so it works without
 * JavaScript, survives a refresh and can be bookmarked. Pure functions, unit-tested.
 */
export type SortDir = 'asc' | 'desc';
export type Sort<K extends string> = { key: K; dir: SortDir };
type Params = Record<string, string | string[] | undefined>;

/** The requested sort if its column is one of `keys`, otherwise the default. */
export function parseSort<K extends string>(
  params: Params,
  keys: readonly K[],
  fallback: Sort<K>,
): Sort<K> {
  const key = typeof params.sort === 'string' ? params.sort : '';
  if (!(keys as readonly string[]).includes(key)) return fallback;
  return { key: key as K, dir: params.dir === 'desc' ? 'desc' : 'asc' };
}

const collator = new Intl.Collator('en-GB', { numeric: true, sensitivity: 'base' });

/** Compares two cell values: text A to Z (numbers inside text in order), numbers low to high. */
export function compareValues(a: unknown, b: unknown): number {
  const blank = (v: unknown) => v === null || v === undefined || v === '';
  if (blank(a) || blank(b)) return blank(a) ? (blank(b) ? 0 : 1) : -1; // blanks always last
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a), String(b));
}

/** A sorted copy. Blanks stay at the bottom in both directions; ties keep their order. */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  sort: Sort<K>,
  value: (row: T, key: K) => unknown,
): T[] {
  return rows
    .map((row, i) => ({ row, i, v: value(row, sort.key) }))
    .sort((x, y) => {
      const blankX = x.v === null || x.v === undefined || x.v === '';
      const blankY = y.v === null || y.v === undefined || y.v === '';
      if (blankX !== blankY) return blankX ? 1 : -1;
      const c = compareValues(x.v, y.v);
      return (sort.dir === 'desc' ? -c : c) || x.i - y.i;
    })
    .map((x) => x.row);
}

/** The address for a column heading: same filters, this column, flipped if it's already active. */
export function sortHref<K extends string>(
  path: string,
  params: Params,
  current: Sort<K>,
  key: K,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (k === 'sort' || k === 'dir' || typeof v !== 'string') continue;
    q.set(k, v);
  }
  q.set('sort', key);
  q.set('dir', current.key === key && current.dir === 'asc' ? 'desc' : 'asc');
  return `${path}?${q.toString()}`;
}
