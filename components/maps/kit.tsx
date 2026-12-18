/**
 * The small set of screen pieces the process map pages use (tiles, tabs, a simple table, notices),
 * brought over with the maps from the build-from-spec trial so those screens stay as tested.
 * Buttons and fields use HQ's own styles.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { fieldClass, linkClass, primaryButton, quietButton } from '@/components/ui';
import { formatGbp } from '@/lib/money';
import { formatDate, formatPlainDate, formatTime } from '@/lib/time';

export const btnCls = primaryButton;
export const btn2Cls = quietButton;
export const linkCls = linkClass;
/** A compact field for spreadsheet-style rows. */
export const inputCls =
  'w-full rounded border border-line bg-surface px-2 py-1 text-sm text-charcoal aria-[invalid=true]:border-iron disabled:bg-shade disabled:text-muted';
export const fieldCls = fieldClass;

export const formatPence = (pence: number) => formatGbp(pence / 100);
export const formatPenceWhole = (pence: number) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(Math.round(pence / 100));
/** 23 Jun 2026 */
export const ukDate = (d: string) => formatPlainDate(d.slice(0, 10));
/** Tue, 23 Jun 2026, 14:05 */
export const ukDateTime = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;
/** Tuesday 23 June 2026 */
export const longDate = (d: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`));
/** Today in London, YYYY-MM-DD. */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-semibold text-charcoal">{title}</h1>
        {sub ? <p className="mt-1 text-sm text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  children,
  actions,
  id,
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  id?: string;
}) {
  return (
    <section
      id={id}
      className="mb-5 rounded-[var(--radius-panel)] border border-line bg-surface p-4"
    >
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-charcoal">{title}</h2>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">{children}</div>;
}

export function Tile({
  label,
  value,
  note,
  href,
  rag,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  href?: string;
  rag?: Rag;
}) {
  const body = (
    <>
      <div className="text-xs font-medium tracking-wide text-muted uppercase">{label}</div>
      <div className="mt-1 font-display text-2xl font-semibold text-charcoal">{value}</div>
      {rag ? (
        <div className="mt-1">
          <RagBadge rag={rag} />
        </div>
      ) : null}
      {note ? <div className="mt-1 text-xs text-muted">{note}</div> : null}
    </>
  );
  const cls = 'block rounded-[var(--radius-tile)] border border-line bg-surface p-3';
  return href ? (
    <Link href={href} className={`${cls} hover:border-network`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export type Rag = 'red' | 'amber' | 'green';
const RAG: Record<Rag, { shape: string; word: string; cls: string }> = {
  red: { shape: '▲', word: 'Red', cls: 'bg-iron-soft text-iron' },
  amber: { shape: '◆', word: 'Amber', cls: 'bg-amber-soft text-amber' },
  green: { shape: '●', word: 'Green', cls: 'bg-ok-soft text-ok' },
};
export function RagBadge({ rag, label }: { rag: Rag; label?: string }) {
  const r = RAG[rag];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold ${r.cls}`}
    >
      <span aria-hidden="true">{r.shape}</span>
      {label ?? r.word}
    </span>
  );
}

export function Badge({
  children,
  tone = 'plain',
}: {
  children: ReactNode;
  tone?: 'plain' | 'warn' | 'bad' | 'good' | 'info';
}) {
  const cls = {
    plain: 'bg-shade text-charcoal',
    warn: 'bg-amber-soft text-amber',
    bad: 'bg-iron-soft text-iron',
    good: 'bg-ok-soft text-ok',
    info: 'bg-network-soft text-network',
  }[tone];
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`}>
      {children}
    </span>
  );
}

export type Column<T> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  align?: 'right';
};

/** A table whose headings sort it; the sort lives in the address (?sort=name&dir=desc). */
export function Table<T>({
  rows,
  columns,
  sort,
  dir,
  base,
  empty,
  rowKey,
}: {
  rows: T[];
  columns: Column<T>[];
  sort?: string;
  dir?: string;
  base?: string;
  empty?: string;
  rowKey: (row: T) => string;
}) {
  const col = columns.find((c) => c.key === sort && c.sort);
  const sorted = col
    ? [...rows].sort((a, b) => {
        const x = col.sort!(a);
        const y = col.sort!(b);
        const r =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), 'en-GB');
        return dir === 'desc' ? -r : r;
      })
    : rows;
  if (rows.length === 0)
    return <p className="text-sm text-muted">{empty ?? 'Nothing here yet.'}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`px-2 py-2 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}
                aria-sort={
                  sort === c.key ? (dir === 'desc' ? 'descending' : 'ascending') : undefined
                }
              >
                {c.sort && base !== undefined ? (
                  <Link
                    href={`${base}${base.includes('?') ? '&' : '?'}sort=${c.key}&dir=${sort === c.key && dir !== 'desc' ? 'desc' : 'asc'}`}
                    className="hover:text-network"
                  >
                    {c.label}
                    {sort === c.key ? (dir === 'desc' ? ' ↓' : ' ↑') : ''}
                  </Link>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={rowKey(r)} className="border-b border-line last:border-0">
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`px-2 py-2 align-top ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}
                >
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'bad' | 'good' | 'warn';
  children: ReactNode;
}) {
  const cls = {
    info: 'bg-network-soft text-network',
    bad: 'bg-iron-soft text-iron',
    good: 'bg-ok-soft text-ok',
    warn: 'bg-amber-soft text-amber',
  }[tone];
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={`mb-4 rounded-md px-3 py-2 text-sm ${cls}`}
    >
      {children}
    </div>
  );
}

export function Tabs({
  tabs,
  current,
}: {
  tabs: { href: string; label: string; key: string }[];
  current: string;
}) {
  return (
    <nav
      aria-label="Record tabs"
      className="sticky top-[49px] z-10 -mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-line bg-paper px-4"
    >
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={`border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap ${t.key === current ? 'border-network text-network' : 'border-transparent text-muted hover:text-charcoal'}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** A labelled input, select or text box (used by the build catalogue settings). */
export function Field({
  label,
  name,
  type = 'text',
  defaultValue,
  required,
  hint,
  options,
  step,
  rows,
  placeholder,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | number | null;
  required?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
  step?: string;
  rows?: number;
  placeholder?: string;
  autoComplete?: string;
}) {
  const id = `f-${name}`;
  const value =
    defaultValue === null || defaultValue === undefined ? undefined : String(defaultValue);
  return (
    <div className="mb-3">
      <label htmlFor={id} className="block text-sm font-medium text-charcoal">
        {label}
        {required ? <span className="text-iron"> *</span> : null}
      </label>
      {options ? (
        <select id={id} name={name} defaultValue={value} required={required} className={inputCls}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : type === 'textarea' ? (
        <textarea
          id={id}
          name={name}
          defaultValue={value}
          required={required}
          rows={rows ?? 4}
          placeholder={placeholder}
          className={inputCls}
        />
      ) : type === 'checkbox' ? (
        <input
          id={id}
          name={name}
          type="checkbox"
          defaultChecked={value === 'true'}
          className="mt-1"
        />
      ) : (
        <input
          id={id}
          name={name}
          type={type}
          defaultValue={value}
          required={required}
          step={step}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={inputCls}
        />
      )}
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
