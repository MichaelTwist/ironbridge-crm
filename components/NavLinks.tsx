'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { activeHref, NAV_GROUPS, NAV_TOP, type NavLink } from '@/lib/nav';

const FOLDED_KEY = 'nav-folded';

function Item({ link, current }: { link: NavLink; current: boolean }) {
  return (
    <li>
      <Link
        href={link.href}
        aria-current={current ? 'page' : undefined}
        className={`flex min-h-11 items-center rounded-tile px-3 text-sm font-medium whitespace-nowrap ${
          current ? 'bg-network-soft text-network' : 'text-charcoal hover:bg-paper'
        }`}
      >
        {link.text}
      </Link>
    </li>
  );
}

/**
 * The main menu, grouped by how the work flows: win it, know the client, deliver it, get paid.
 * Groups fold away and stay folded; on a phone the whole menu sits behind one button.
 */
export function NavLinks({
  isAdmin = false,
  creditName = 'Ingots',
}: {
  isAdmin?: boolean;
  creditName?: string;
}) {
  const path = usePathname();
  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    links: g.links.map((l) => (l.href === '/books/ingots' ? { ...l, text: creditName } : l)),
  }));
  const [folded, setFolded] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '[]');
      if (Array.isArray(saved)) setFolded(saved.filter((v) => typeof v === 'string'));
    } catch {
      // Nothing saved yet, or it was unreadable: show every group.
    }
  }, []);
  useEffect(() => setOpen(false), [path]);

  const all = [
    ...NAV_TOP,
    ...groups.flatMap((g) => g.links),
    ...(isAdmin ? [{ href: '/settings', text: 'Settings' }] : []),
  ];
  const current = activeHref(path, all);
  const toggle = (name: string) => {
    const next = folded.includes(name) ? folded.filter((n) => n !== name) : [...folded, name];
    setFolded(next);
    try {
      localStorage.setItem(FOLDED_KEY, JSON.stringify(next));
    } catch {
      // Private browsing: folding still works for this visit.
    }
  };

  return (
    <nav aria-label="Main" className="px-2 pb-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="main-menu"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between rounded-tile border border-line px-3 text-sm font-medium lg:hidden"
      >
        Menu
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      <div id="main-menu" className={`${open ? 'block' : 'hidden'} mt-2 lg:mt-0 lg:block`}>
        <ul className="flex flex-col gap-1">
          {NAV_TOP.map((l) => (
            <Item key={l.href} link={l} current={current === l.href} />
          ))}
        </ul>
        {groups.map((g) => {
          const isFolded = folded.includes(g.name) && !g.links.some((l) => l.href === current);
          const id = `nav-${g.name.toLowerCase().replace(/\W+/g, '-')}`;
          return (
            <div key={g.name} className="mt-3">
              <button
                type="button"
                aria-expanded={!isFolded}
                aria-controls={id}
                onClick={() => toggle(g.name)}
                className="flex min-h-9 w-full items-center justify-between px-3 text-xs font-semibold tracking-wide text-muted uppercase hover:text-charcoal"
              >
                {g.name}
                <span aria-hidden="true">{isFolded ? '+' : '−'}</span>
              </button>
              <ul id={id} className={`${isFolded ? 'hidden' : 'flex'} flex-col gap-1`}>
                {g.links.map((l) => (
                  <Item key={l.href} link={l} current={current === l.href} />
                ))}
              </ul>
            </div>
          );
        })}
        {isAdmin && (
          <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-3">
            <Item
              link={{ href: '/settings', text: 'Settings' }}
              current={current === '/settings'}
            />
          </ul>
        )}
      </div>
    </nav>
  );
}
