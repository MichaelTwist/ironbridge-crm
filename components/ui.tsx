import Link from 'next/link';
import type { ReactNode } from 'react';

export const fieldClass =
  'mt-1 w-full rounded-tile border border-line bg-surface px-3 py-2.5 text-base text-charcoal aria-[invalid=true]:border-iron';
export const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-network px-5 py-2 font-semibold text-on-accent hover:bg-network-bright disabled:opacity-60';
export const quietButton =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 py-2 text-sm font-medium text-charcoal hover:border-muted';
export const dangerButton =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-iron px-5 py-2 text-sm font-medium text-iron hover:bg-iron-soft';
export const linkClass = 'text-network underline-offset-4 hover:underline';

export function PageHeader({
  title,
  eyebrow,
  actions,
  icon,
}: {
  title: string;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="text-sm font-medium text-muted">{eyebrow}</p>}
        <h1 className="flex items-center gap-3 font-display text-2xl font-semibold text-charcoal">
          {icon}
          {title}
        </h1>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  children,
  actions,
}: {
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-panel border border-line bg-surface p-5">
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const BADGE_TONES: Record<string, string> = {
  client: 'bg-network-soft text-network',
  active: 'bg-network-soft text-network',
  new: 'bg-network-soft text-network',
  prospect: 'bg-violet-soft text-violet',
  proposed: 'bg-violet-soft text-violet',
  contacted: 'bg-violet-soft text-violet',
  on_hold: 'bg-iron-soft text-iron',
  deadline: 'bg-iron-soft text-iron',
  do_not_contact: 'bg-iron-soft text-iron',
  red: 'bg-iron-soft text-iron',
  amber: 'bg-amber-soft text-amber',
  green: 'bg-ok-soft text-ok',
};

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        BADGE_TONES[tone] ?? 'bg-paper text-muted ring-1 ring-line'
      }`}
    >
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted">{children}</p>;
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (shown.length === 0) return null;
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {shown.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs font-medium tracking-wide text-muted uppercase">{k}</dt>
          <dd className="mt-0.5 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Field({
  name,
  label,
  error,
  hint,
  children,
}: {
  name: string;
  label: string;
  error?: string | undefined;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-medium text-charcoal">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-sm text-iron">
          {error}
        </p>
      )}
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  quiet,
}: {
  href: string;
  children: ReactNode;
  quiet?: boolean;
}) {
  return (
    <Link href={href} className={quiet ? quietButton : primaryButton}>
      {children}
    </Link>
  );
}
