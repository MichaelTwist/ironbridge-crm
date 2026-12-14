export type NavLink = { href: string; text: string; also?: string[] };
export type NavGroup = { name: string; links: NavLink[] };

/** Always at the top of the menu. */
export const NAV_TOP: NavLink[] = [
  { href: '/home', text: 'Home' },
  { href: '/ask', text: 'Ask Rivet' },
];

/** The menu, grouped by how the work flows: win it, know the client, deliver it, get paid. */
export const NAV_GROUPS: NavGroup[] = [
  {
    name: 'Win work',
    links: [
      { href: '/enquiries', text: 'Enquiries' },
      { href: '/marketing', text: 'Marketing', also: ['/campaigns'] },
      { href: '/books/quotes', text: 'Quotes' },
    ],
  },
  {
    name: 'Clients',
    links: [
      { href: '/organisations', text: 'Organisations' },
      { href: '/contacts', text: 'Contacts' },
      { href: '/discovery', text: 'Discovery' },
    ],
  },
  {
    name: 'Deliver',
    links: [
      { href: '/engagements', text: 'Engagements' },
      { href: '/diary', text: 'Diary' },
      { href: '/time', text: 'Time' },
      { href: '/reports', text: 'Reports' },
    ],
  },
  {
    name: 'Money',
    links: [
      { href: '/books/ingots', text: 'Ingots' },
      { href: '/books/invoices', text: 'Invoices' },
      { href: '/books', text: 'Books' },
    ],
  },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/**
 * Which menu link the page belongs to: the longest link that the path sits under, so
 * /books/quotes lights up Quotes rather than Books.
 */
export function activeHref(path: string, links: NavLink[]): string | null {
  let best: string | null = null;
  let bestLength = -1;
  for (const l of links) {
    for (const h of [l.href, ...(l.also ?? [])]) {
      if (under(path, h) && h.length > bestLength) {
        best = l.href;
        bestLength = h.length;
      }
    }
  }
  return best;
}
