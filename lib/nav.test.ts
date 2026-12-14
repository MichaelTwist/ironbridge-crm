import { describe, expect, it } from 'vitest';
import { activeHref, NAV_GROUPS, NAV_TOP } from './nav';

const all = [
  ...NAV_TOP,
  ...NAV_GROUPS.flatMap((g) => g.links),
  { href: '/settings', text: 'Settings' },
];

describe('activeHref', () => {
  it('picks the longest matching link', () => {
    expect(activeHref('/books/quotes', all)).toBe('/books/quotes');
    expect(activeHref('/books/ingots', all)).toBe('/books/ingots');
    expect(activeHref('/books/expenses/new', all)).toBe('/books');
    expect(activeHref('/books', all)).toBe('/books');
  });
  it('lights Marketing for campaign pages', () => {
    expect(activeHref('/campaigns/lists', all)).toBe('/marketing');
  });
  it('matches whole path segments only', () => {
    expect(activeHref('/diaryx', all)).toBeNull();
    expect(activeHref('/organisations/abc/credits', all)).toBe('/organisations');
  });
  it('lists every link once', () => {
    const hrefs = all.map((l) => l.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
