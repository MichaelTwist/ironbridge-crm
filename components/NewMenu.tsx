'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const ITEMS: [href: string, text: string][] = [
  ['/pipeline/new', 'Deal'],
  ['/contacts/new', 'Contact'],
  ['/organisations/new', 'Company'],
  ['/engagements/new', 'Engagement'],
  ['/diary/new', 'Diary entry'],
  ['/books/new?kind=quote', 'Quote'],
  ['/books/expenses/new', 'Expense'],
];

/** "+ New" under the search box: add the everyday records from any page. */
export function NewMenu() {
  const path = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  // The menu lives in the layout, so close it after it has taken you somewhere.
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [path]);
  return (
    <details ref={ref} className="group relative shrink-0 px-4 pb-3 lg:px-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-full bg-network px-3 text-sm font-semibold text-on-accent hover:bg-network-bright [&::-webkit-details-marker]:hidden">
        + New
      </summary>
      <ul className="absolute inset-x-4 z-20 mt-1 rounded-tile border border-line bg-surface p-1 shadow-lg lg:inset-x-5">
        {ITEMS.map(([href, text]) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-11 items-center rounded-tile px-3 text-sm text-charcoal hover:bg-paper"
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
