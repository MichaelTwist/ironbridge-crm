'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  ['/home', 'Home'],
  ['/ask', 'Ask Rivet'],
  ['/diary', 'Diary'],
  ['/contacts', 'Contacts'],
  ['/organisations', 'Organisations'],
  ['/engagements', 'Engagements'],
  ['/enquiries', 'Enquiries'],
  ['/marketing', 'Marketing'],
  ['/books', 'Books'],
  ['/reports', 'Reports'],
] as const;

export function NavLinks({ isAdmin = false }: { isAdmin?: boolean }) {
  const path = usePathname();
  const links = isAdmin ? [...LINKS, ['/settings', 'Settings'] as const] : LINKS;
  return (
    <nav
      aria-label="Main"
      className="overflow-x-auto px-2 pb-2 lg:min-h-0 lg:flex-1 lg:overflow-x-visible lg:overflow-y-auto lg:px-3"
    >
      <ul className="flex gap-1 lg:flex-col">
        {links.map(([href, text]) => {
          const current =
            path === href ||
            path.startsWith(`${href}/`) ||
            (href === '/marketing' && (path === '/campaigns' || path.startsWith('/campaigns/')));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-tile px-3 text-sm font-medium whitespace-nowrap ${
                  current ? 'bg-network-soft text-network' : 'text-charcoal hover:bg-paper'
                }`}
              >
                {text}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
