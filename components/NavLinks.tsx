'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  ['/home', 'Home'],
  ['/diary', 'Diary'],
  ['/contacts', 'Contacts'],
  ['/organisations', 'Organisations'],
  ['/engagements', 'Engagements'],
  ['/enquiries', 'Enquiries'],
] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="overflow-x-auto px-2 pb-2 lg:px-3">
      <ul className="flex gap-1 lg:flex-col">
        {LINKS.map(([href, text]) => {
          const current = path === href || path.startsWith(`${href}/`);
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
