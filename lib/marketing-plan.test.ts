import { describe, expect, it } from 'vitest';
import {
  isLate,
  isoDate,
  matchOwner,
  parseCsv,
  parsePlanCsv,
  planProgress,
} from './marketing-plan';

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, commas and line breaks inside quotes', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi""\nthere"\n\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"\nthere'],
    ]);
  });
});

describe('isoDate', () => {
  it('accepts ISO and UK dates and refuses impossible ones', () => {
    expect(isoDate('2027-01-13')).toBe('2027-01-13');
    expect(isoDate('13/01/2027')).toBe('2027-01-13');
    expect(isoDate('')).toBeNull();
    expect(isoDate('2027-02-30')).toBeUndefined();
    expect(isoDate('Jan 13')).toBeUndefined();
  });
});

const HEADER = 'ref,workstream,title,kind,channel,start,due,owner,status,depends_on,notes,link';

describe('parsePlanCsv', () => {
  it('reads a good plan with defaults', () => {
    const r = parsePlanCsv(
      `${HEADER}\nMKT-001,Brand,Sign off brand guidelines,milestone,,,2027-01-08,Mike,,,,\nMKT-002,Website,Build services page,build,website,2027-01-04,2027-01-15,Mike,In Progress,MKT-001,"Copy from story, v1",https://example.com/brief`,
    );
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({
      ref: 'MKT-001',
      kind: 'milestone',
      status: 'planned',
      channel: null,
    });
    expect(r.rows[1]).toMatchObject({
      status: 'in_progress',
      depends_on: ['MKT-001'],
      notes: 'Copy from story, v1',
      start_on: '2027-01-04',
    });
  });
  it('accepts columns in any order and headers in any case', () => {
    const r = parsePlanCsv('Title,REF\nHello,A1');
    expect(r.rows).toEqual([expect.objectContaining({ ref: 'A1', title: 'Hello', kind: 'task' })]);
  });
  it('reports each bad row by its spreadsheet row number', () => {
    const r = parsePlanCsv(
      `${HEADER}\nA1,,Fine,task,,,,,,,,\nA1,,Dup,task,,,,,,,,\nB 2,,,video,tv,2027-13-01,2027-01-01,,soon,,,http://x\nC3,,Late start,task,,2027-02-01,2027-01-01,,,ZZ,,`,
    );
    expect(r.rows.map((x) => x.ref)).toEqual(['A1']);
    expect(r.errors[0]).toContain('Row 3 (A1): ref A1 appears twice');
    expect(r.errors[1]).toMatch(
      /^Row 4 \(B 2\): ref must be.*title is required.*kind must be.*channel must be.*status must be.*start must be.*link must be/,
    );
    expect(r.errors[2]).toContain('Row 5 (C3): due is before start');
  });
  it('flags a dependency that is not in the file', () => {
    const r = parsePlanCsv(`${HEADER}\nA1,,One,task,,,,,,B9,,`);
    expect(r.errors).toEqual(["A1 depends on B9, which isn't in the file."]);
  });
  it('needs a header with ref and title', () => {
    expect(parsePlanCsv('name\nx').errors).toEqual([
      'The header row has no "ref" column.',
      'The header row has no "title" column.',
    ]);
  });
});

describe('owners and progress', () => {
  const users = [
    { id: '1', display_name: 'Mike Example' },
    { id: '2', display_name: 'Sam Sample' },
  ];
  it('matches whole or first names, only when unambiguous', () => {
    expect(matchOwner('mike', users)).toBe('1');
    expect(matchOwner('Sam Sample', users)).toBe('2');
    expect(matchOwner('Alex', users)).toBeNull();
  });
  it('counts done, late and blocked, ignoring dropped', () => {
    const items = [
      { status: 'done', due_on: '2027-01-01', start_on: null },
      { status: 'planned', due_on: '2027-01-01', start_on: null },
      { status: 'blocked', due_on: null, start_on: null },
      { status: 'dropped', due_on: '2027-01-01', start_on: null },
    ];
    expect(isLate(items[1]!, '2027-01-02')).toBe(true);
    expect(planProgress(items, '2027-01-02')).toEqual({
      total: 3,
      done: 1,
      late: 1,
      blocked: 1,
      percent: 33,
    });
  });
});
