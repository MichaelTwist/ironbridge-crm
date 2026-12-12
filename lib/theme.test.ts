import { describe, expect, it } from 'vitest';
import { parseTheme } from './theme';

describe('parseTheme', () => {
  it('keeps a known choice', () => {
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('light')).toBe('light');
  });
  it('falls back to following the device', () => {
    expect(parseTheme(undefined)).toBe('auto');
    expect(parseTheme('')).toBe('auto');
    expect(parseTheme('"><script>')).toBe('auto');
  });
});
