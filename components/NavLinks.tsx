'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { activeHref, linkText, MODULES } from '@/lib/nav';
import { useActiveModule } from './ModuleContext';

/**
 * The side menu: the pages of the module chosen in the top bar. On a phone it sits behind one
 * button.
 */
export function NavLinks({
  creditName = 'Ingots',
  isAdmin = false,
}: {
  creditName?: string;
  isAdmin?: boolean;
}) {
  const path = usePathname();
  const key = useActiveModule();
  const mod = MODULES.find((m) => m.key === key) ?? MODULES[0]!;
  const links = mod.links
    .filter((l) => !l.admin || isAdmin)
    .map((l) => ({ ...l, text: linkText(l.text, creditName) }));
  const current = activeHref(path, links);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  return (
    <nav
      aria-label={`${mod.name} menu`}
      className="px-2 pb-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-3"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="main-menu"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between rounded-tile border border-line px-3 text-sm font-medium lg:hidden"
      >
        {mod.name} menu
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      <div id="main-menu" className={`${open ? 'block' : 'hidden'} mt-2 lg:mt-0 lg:block`}>
        <Link
          href={mod.href}
          title={`${mod.name} dashboard`}
          className="block rounded-tile px-3 pt-1 pb-2 hover:bg-paper"
        >
          <span className="block text-xs font-semibold tracking-wide text-muted uppercase">
            {mod.name}
          </span>
          <span className="block text-xs text-muted">{mod.blurb}</span>
        </Link>
        <ul className="flex flex-col gap-1">
          {links.map((l) => {
            const on = current === l.href;
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={on ? 'page' : undefined}
                  className={`flex min-h-11 items-center rounded-tile px-3 text-sm font-medium whitespace-nowrap ${
                    on ? 'bg-network-soft text-network' : 'text-charcoal hover:bg-paper'
                  }`}
                >
                  {l.text}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
