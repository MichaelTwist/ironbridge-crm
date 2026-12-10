import { describe, expect, it } from 'vitest';
import { toInternational } from './phone';

describe('toInternational', () => {
  it.each([
    ['07700 900123', '+447700900123'],
    ['+44 7700 900123', '+447700900123'],
    ['+44 (0)7700 900123', '+447700900123'],
    ['0044 7700 900123', '+447700900123'],
    ['+353 85 123 4567', '+353851234567'],
  ])('reads %s', (input, expected) => {
    expect(toInternational(input)).toBe(expected);
  });

  it.each(['', '12345', 'call me', '+0 7700 900123', '07700-900-123-456-789'])(
    'refuses %s',
    (input) => {
      expect(toInternational(input)).toBeNull();
    },
  );
});
