import { describe, expect, it } from 'vitest';
import { formatGbp } from './money';

describe('formatGbp', () => {
  it('formats pounds and pence', () => {
    expect(formatGbp(8500)).toBe('£8,500.00');
    expect(formatGbp('14000.5')).toBe('£14,000.50');
  });
  it('shows nothing for no value', () => {
    expect(formatGbp(null)).toBe('');
  });
});
