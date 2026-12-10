import { describe, expect, it } from 'vitest';
import { formatPlainDate, londonDate, londonToUtc, utcToLondonInput } from './time';

describe('londonToUtc', () => {
  it('treats winter times as UTC', () => {
    expect(londonToUtc('2026-12-10T14:30')).toBe('2026-12-10T14:30:00.000Z');
  });
  it('takes an hour off summer times', () => {
    expect(londonToUtc('2026-07-01T09:00')).toBe('2026-07-01T08:00:00.000Z');
  });
  it('reads a date alone as midnight London time', () => {
    expect(londonToUtc('2026-07-01')).toBe('2026-06-30T23:00:00.000Z');
    expect(londonToUtc('2026-12-25')).toBe('2026-12-25T00:00:00.000Z');
  });
  it('uses the first of the repeated autumn hour', () => {
    // 25 Oct 2026: clocks go back at 02:00 BST, so 01:30 happens twice.
    expect(londonToUtc('2026-10-25T01:30')).toBe('2026-10-25T00:30:00.000Z');
  });
  it('moves a time in the spring gap forward', () => {
    // 29 Mar 2026: 01:00 GMT jumps to 02:00 BST, so 01:30 doesn't exist.
    expect(londonToUtc('2026-03-29T01:30')).toBe('2026-03-29T01:30:00.000Z');
  });
  it.each([
    '',
    'tomorrow',
    '2026-02-30T10:00',
    '2026-12-10T24:00',
    '2026-12-10T10:60',
    '10/12/2026',
  ])('rejects %j', (v) => expect(londonToUtc(v)).toBeNull());
});

describe('utcToLondonInput and londonDate', () => {
  it('round-trips summer and winter times', () => {
    for (const local of ['2026-07-01T09:00', '2026-12-10T14:30', '2027-03-28T23:15']) {
      expect(utcToLondonInput(londonToUtc(local)!)).toBe(local);
    }
  });
  it('gives the London date for a late-evening UTC time in summer', () => {
    expect(londonDate('2026-06-30T23:30:00.000Z')).toBe('2026-07-01');
  });
});

describe('formatPlainDate', () => {
  it('formats without shifting the day', () => {
    expect(formatPlainDate('2026-11-03')).toBe('3 Nov 2026');
  });
});

import { addDays, weekStart } from './time';

describe('weekStart and addDays', () => {
  it('finds the Monday of the week', () => {
    expect(weekStart('2026-12-10')).toBe('2026-12-07'); // Thursday
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // Monday
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // Sunday
  });
  it('adds days across months and years', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2026-03-02', -2)).toBe('2026-02-28');
  });
});
