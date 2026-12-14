import { describe, expect, it } from 'vitest';
import {
  activeHref,
  activeModule,
  CREDIT_NAME,
  linkText,
  MODULES,
  moduleForDocument,
  visibleModules,
} from './nav';

const all = MODULES.flatMap((m) => m.links);

describe('activeHref', () => {
  it('picks the longest matching link', () => {
    expect(activeHref('/books/quotes', all)).toBe('/books/quotes');
    expect(activeHref('/books/ingots', all)).toBe('/books/ingots');
    expect(activeHref('/books/expenses/new', all)).toBe('/books/expenses');
    expect(activeHref('/books', all)).toBe('/books');
    expect(activeHref('/campaigns/lists/abc', all)).toBe('/campaigns/lists');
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

describe('activeModule', () => {
  it('finds the module from the address', () => {
    expect(activeModule('/home')).toBe('home');
    expect(activeModule('/pipeline/abc')).toBe('crm');
    expect(activeModule('/diary/abc')).toBe('home');
    expect(activeModule('/organisations/abc/registers')).toBe('crm');
    expect(activeModule('/books/quotes')).toBe('crm');
    expect(activeModule('/books/orders')).toBe('crm');
    expect(activeModule('/books/invoices')).toBe('books');
    expect(activeModule('/books/expenses/new')).toBe('books');
    expect(activeModule('/engagements/abc/programme')).toBe('delivery');
    expect(activeModule('/campaigns/abc')).toBe('marketing');
    expect(activeModule('/settings/framework/xyz')).toBe('settings');
  });
  it('lets a page say which module it belongs to', () => {
    expect(activeModule('/books/abc', moduleForDocument('quote'))).toBe('crm');
    expect(activeModule('/books/abc', moduleForDocument('order'))).toBe('crm');
    expect(activeModule('/books/abc', moduleForDocument('invoice'))).toBe('books');
  });
  it('falls back to Home', () => {
    expect(activeModule('/nowhere')).toBe('home');
  });
});

describe('module dashboards', () => {
  it('opens each module on its dashboard, the first link in its menu', () => {
    for (const m of MODULES) expect(m.links[0]?.href).toBe(m.href);
    expect(MODULES.find((m) => m.key === 'crm')?.href).toBe('/crm');
    expect(MODULES.find((m) => m.key === 'delivery')?.href).toBe('/delivery');
    expect(activeModule('/crm')).toBe('crm');
    expect(activeModule('/delivery')).toBe('delivery');
  });
});

describe('modules', () => {
  it('shows Settings to admins only', () => {
    expect(visibleModules(false).map((m) => m.key)).not.toContain('settings');
    expect(visibleModules(true).map((m) => m.key)).toContain('settings');
  });
  it('never hard-codes the credit name', () => {
    expect(all.some((l) => l.text.includes('Ingots'))).toBe(false);
    expect(linkText(`Framework and ${CREDIT_NAME}`, 'Bolts')).toBe('Framework and Bolts');
  });
});
