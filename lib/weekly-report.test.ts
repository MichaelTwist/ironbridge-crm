import { describe, expect, it } from 'vitest';
import { buildWeeklyReport, reportEngagement, type ReportEngagementInput } from './weekly-report';

// Monday 11 January 2027. The programme starts Monday 4 January 2027 (1 January is a holiday).
const TODAY = '2027-01-11';
const HOLS = ['2027-01-01'];

const eng = (over: Partial<ReportEngagementInput> = {}): ReportEngagementInput => ({
  id: 'e1',
  ref: 'ENG-2027-001',
  title: 'Example improvement project',
  organisationId: 'o1',
  organisation: 'Example Engineering Ltd',
  startDate: '2027-01-04',
  endDate: '2027-02-26',
  tasks: [],
  links: [],
  ...over,
});
const task = (
  id: string,
  durationDays: number,
  percent = 0,
  completedOn: string | null = null,
) => ({
  id,
  name: `Task ${id}`,
  durationDays,
  startNoEarlierThan: null,
  percent,
  completedOn,
});

describe('reportEngagement', () => {
  it('flags an engagement with no programme as amber', () => {
    const r = reportEngagement(TODAY, eng(), HOLS);
    expect(r.rag).toBe('amber');
    expect(r.reasons).toEqual(['No programme yet']);
  });

  it('is green when everything is on plan, and lists what is due this week', () => {
    // a: 4–8 Jan, done on 8 Jan. b: 11–13 Jan (due this week). c: milestone after b.
    const r = reportEngagement(
      TODAY,
      eng({
        tasks: [task('a', 5, 100, '2027-01-08'), task('b', 3, 40), task('c', 0)],
        links: [
          { pred: 'a', succ: 'b' },
          { pred: 'b', succ: 'c' },
        ],
      }),
      HOLS,
    );
    expect(r.rag).toBe('green');
    expect(r.reasons).toEqual(['On plan']);
    expect(r.done.map((d) => [d.taskId, d.date])).toEqual([['a', '2027-01-08']]);
    expect(r.due.map((d) => [d.taskId, d.date])).toEqual([['b', '2027-01-13']]);
    expect(r.milestones.map((d) => [d.taskId, d.date])).toEqual([['c', '2027-01-13']]);
    expect(r.behind).toEqual([]);
    expect(r.plannedFinish).toBe('2027-01-13');
  });

  it('is red when a critical task is behind plan, with working days late', () => {
    // a: 4–8 Jan, only 60% by Monday 11th: 1 working day late, and it drives the finish.
    const r = reportEngagement(
      TODAY,
      eng({ tasks: [task('a', 5, 60), task('b', 3)], links: [{ pred: 'a', succ: 'b' }] }),
      HOLS,
    );
    expect(r.rag).toBe('red');
    expect(r.behind).toMatchObject([
      { taskId: 'a', date: '2027-01-08', daysLate: 1, critical: true },
    ]);
    expect(r.reasons[0]).toBe('1 task behind plan, 1 on the critical path');
  });

  it('is amber when only a task with float is behind plan', () => {
    // a (2 days) and b (10 days) both start 4 Jan; a has float, so being late is amber.
    const r = reportEngagement(TODAY, eng({ tasks: [task('a', 2, 50), task('b', 10, 50)] }), HOLS);
    expect(r.rag).toBe('amber');
    expect(r.behind.map((b) => b.taskId)).toEqual(['a']);
    expect(r.reasons).toEqual(['1 task behind plan']);
  });

  it('is red when the planned finish is after the agreed end date', () => {
    const r = reportEngagement(TODAY, eng({ endDate: '2027-01-15', tasks: [task('a', 20)] }), HOLS);
    expect(r.rag).toBe('red');
    expect(r.reasons).toContain('Finishes after the agreed end date (15 Jan 2027)');
  });

  it('is red when the links go round in a loop', () => {
    const r = reportEngagement(
      TODAY,
      eng({
        tasks: [task('a', 1), task('b', 1)],
        links: [
          { pred: 'a', succ: 'b' },
          { pred: 'b', succ: 'a' },
        ],
      }),
      HOLS,
    );
    expect(r.rag).toBe('red');
    expect(r.reasons[0]).toMatch(/can't be worked out/);
  });

  it('leaves out work finished before last week and milestones beyond four weeks', () => {
    const r = reportEngagement(
      TODAY,
      eng({
        startDate: '2026-12-01',
        tasks: [
          task('old', 2, 100, '2026-12-02'),
          { ...task('m', 0), startNoEarlierThan: '2027-03-01' },
        ],
      }),
      HOLS,
    );
    expect(r.done).toEqual([]);
    expect(r.milestones).toEqual([]);
  });
});

describe('buildWeeklyReport', () => {
  it('orders red, amber, green and counts each', () => {
    const report = buildWeeklyReport(
      TODAY,
      [
        eng({ id: 'g', ref: 'ENG-2027-003', tasks: [task('x', 30)] }),
        eng({ id: 'a', ref: 'ENG-2027-002' }),
        eng({ id: 'r', ref: 'ENG-2027-001', endDate: '2027-01-05', tasks: [task('y', 30)] }),
      ],
      HOLS,
    );
    expect(report.engagements.map((e) => e.id)).toEqual(['r', 'a', 'g']);
    expect(report.counts).toEqual({ red: 1, amber: 1, green: 1 });
    expect(report).toMatchObject({
      weekStart: '2027-01-11',
      weekEnd: '2027-01-17',
      lastWeekStart: '2027-01-04',
      lastWeekEnd: '2027-01-10',
    });
  });
});
