/** `admin`: only admins see the link (the page refuses everyone else anyway). */
export type NavLink = { href: string; text: string; also?: string[]; admin?: boolean };
export type ModuleKey = 'home' | 'crm' | 'delivery' | 'books' | 'marketing' | 'settings';
export type Module = {
  key: ModuleKey;
  name: string;
  /** What the module is for, in a few words: shown under its name in the side menu. */
  blurb: string;
  /** The module's dashboard: where its name in the top bar and the side menu goes. */
  href: string;
  links: NavLink[];
  adminOnly?: boolean;
};

/** Stand-in for the credit name in menu text; swapped for the name set in Settings. */
export const CREDIT_NAME = '{credits}';

/**
 * IronBridge HQ is a set of modules that share one address book. The bar along the top switches
 * module; the side menu lists the chosen module's pages. Companies, contacts and the diary are
 * shared: they sit in the module where you'd reach for them, and every module links to them.
 */
export const MODULES: Module[] = [
  {
    key: 'home',
    name: 'Home',
    blurb: 'Today, diary and Rivet',
    href: '/home',
    links: [
      { href: '/home', text: 'Today' },
      { href: '/diary', text: 'Diary' },
      { href: '/ask', text: 'Ask Rivet' },
      { href: '/search', text: 'Search' },
    ],
  },
  {
    key: 'crm',
    name: 'CRM',
    blurb: 'Win the work',
    href: '/crm',
    links: [
      { href: '/crm', text: 'Dashboard' },
      { href: '/pipeline', text: 'Pipeline' },
      { href: '/enquiries', text: 'Enquiries' },
      { href: '/organisations', text: 'Companies' },
      { href: '/contacts', text: 'Contacts' },
      { href: '/books/quotes', text: 'Quotes' },
      { href: '/books/orders', text: 'Sales orders' },
    ],
  },
  {
    key: 'delivery',
    name: 'Delivery',
    blurb: 'Do the work',
    href: '/delivery',
    links: [
      { href: '/delivery', text: 'Dashboard' },
      { href: '/engagements', text: 'Engagements', also: ['/maps'] },
      { href: '/discovery', text: 'Discovery' },
      { href: '/time', text: 'Time' },
      { href: '/reports', text: 'Weekly report' },
    ],
  },
  {
    key: 'books',
    name: 'Books',
    blurb: 'Get paid',
    href: '/books',
    links: [
      { href: '/books', text: 'Dashboard' },
      { href: '/books/ready-to-invoice', text: 'Ready to invoice' },
      { href: '/books/invoices', text: 'Invoices' },
      { href: '/books/purchase-orders', text: 'Purchase orders' },
      { href: '/books/bills', text: 'Bills to pay' },
      { href: '/books/expenses', text: 'Expenses' },
      { href: '/books/ingots', text: CREDIT_NAME },
      { href: '/books/profit-and-loss', text: 'Profit and loss' },
      { href: '/books/export', text: 'QuickBooks export', admin: true },
    ],
  },
  {
    key: 'marketing',
    name: 'Marketing',
    blurb: 'Fill the pipeline',
    href: '/marketing',
    links: [
      { href: '/marketing', text: 'Dashboard and plan' },
      { href: '/campaigns', text: 'Campaigns' },
      { href: '/campaigns/lists', text: 'Mailing lists' },
    ],
  },
  {
    key: 'settings',
    name: 'Settings',
    blurb: 'How HQ works',
    href: '/settings',
    adminOnly: true,
    links: [
      { href: '/settings', text: 'Alerts, email and working days' },
      { href: '/settings/framework', text: `Framework and ${CREDIT_NAME}` },
      { href: '/settings/discovery', text: 'Discovery questions' },
      { href: '/settings/build-catalogue', text: 'Build catalogue' },
      { href: '/settings/books', text: 'Books' },
      { href: '/settings/services', text: 'Service codes and prices' },
      { href: '/settings/users', text: 'Users and access' },
    ],
  },
];

/** The modules a person sees: Settings only for admins. */
export function visibleModules(isAdmin: boolean): Module[] {
  return MODULES.filter((m) => !m.adminOnly || isAdmin);
}

/** Menu text with the credit name filled in, so "Ingots" is never hard-coded. */
export function linkText(text: string, creditName: string): string {
  return text.replaceAll(CREDIT_NAME, creditName);
}

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

function longestMatch(path: string, links: NavLink[]): { href: string; length: number } | null {
  let best: { href: string; length: number } | null = null;
  for (const l of links) {
    for (const h of [l.href, ...(l.also ?? [])]) {
      if (under(path, h) && (!best || h.length > best.length))
        best = { href: l.href, length: h.length };
    }
  }
  return best;
}

/**
 * Which menu link the page belongs to: the longest link that the path sits under, so
 * /books/quotes lights up Quotes rather than Books.
 */
export function activeHref(path: string, links: NavLink[]): string | null {
  return longestMatch(path, links)?.href ?? null;
}

/**
 * Which module a page belongs to. A page that can't tell from its address (a quote and an
 * invoice share /books/<id>) passes a hint; otherwise the longest matching link wins.
 */
export function activeModule(path: string, hint: ModuleKey | null = null): ModuleKey {
  if (hint) return hint;
  let best: { key: ModuleKey; length: number } | null = null;
  for (const m of MODULES) {
    const hit = longestMatch(path, m.links);
    if (hit && (!best || hit.length > best.length)) best = { key: m.key, length: hit.length };
  }
  return best?.key ?? 'home';
}

/**
 * Which module a finance document belongs to: quotes and orders are sales (CRM); invoices,
 * purchase orders and supplier bills are Books.
 */
export function moduleForDocument(kind: string): 'crm' | 'books' {
  return kind === 'quote' || kind === 'order' ? 'crm' : 'books';
}
