'use client';

import Link from 'next/link';
import { visibleModules } from '@/lib/nav';
import { useActiveModule } from './ModuleContext';

/**
 * The bar along the top (48px tabs plus a 1px border: record tabs pin themselves 49px down, under
 * it, so change both together): one tab per module the person can see. On a phone it scrolls sideways.
 */
export function ModuleBar({ isAdmin, hidden = [] }: { isAdmin: boolean; hidden?: string[] }) {
  const current = useActiveModule();
  return (
    <nav
      aria-label="Modules"
      className="sticky top-0 z-10 overflow-x-auto border-b border-line bg-surface print:hidden"
    >
      <ul className="mx-auto flex max-w-6xl gap-1 px-2 sm:px-6">
        {visibleModules(isAdmin)
          .filter((m) => !hidden.includes(m.key))
          .map((m) => {
            const on = m.key === current;
            return (
              <li key={m.key}>
                <Link
                  href={m.href}
                  aria-current={on ? 'true' : undefined}
                  className={`inline-flex min-h-12 items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap ${
                    on
                      ? 'border-network text-network'
                      : 'border-transparent text-muted hover:text-charcoal'
                  }`}
                >
                  {m.name}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
