import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { columnClass, diaryGridCss, heightClass, topClass } from './diary-grid';

describe('diary grid classes', () => {
  it('snaps times to 5 minutes', () => {
    expect(topClass(9 * 60 + 30)).toBe('dg-t-114');
    expect(topClass(9 * 60 + 32)).toBe('dg-t-114');
    expect(topClass(-10)).toBe('dg-t-0');
    expect(topClass(25 * 60)).toBe('dg-t-288');
  });
  it('gives every entry some height', () => {
    expect(heightClass(30)).toBe('dg-h-6');
    expect(heightClass(1)).toBe('dg-h-1');
  });
  it('caps side-by-side columns', () => {
    expect(columnClass(0, 1)).toBe('dg-c-0-1');
    expect(columnClass(9, 12)).toBe('dg-c-7-8');
  });
  it('every class used has a rule, and the stylesheet is up to date', () => {
    const css = readFileSync(new URL('../app/diary-grid.css', import.meta.url), 'utf8');
    expect(css).toBe(diaryGridCss());
    for (const c of ['dg-t-0', 'dg-t-288', 'dg-h-288', 'dg-c-7-8']) expect(css).toContain(`.${c}{`);
  });
});
