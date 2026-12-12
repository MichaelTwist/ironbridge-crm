import { describe, expect, it } from 'vitest';
import { buildWeeklyReport } from './weekly-report';
import { reportHtml, reportSubject, reportText } from './weekly-report-email';

const report = buildWeeklyReport(
  '2027-01-11',
  [
    {
      id: 'e1',
      ref: 'ENG-2027-001',
      title: 'Example <script> project',
      organisationId: 'o1',
      organisation: 'Example & Sons Ltd',
      startDate: '2027-01-04',
      endDate: '2027-03-01',
      tasks: [
        {
          id: 'a',
          name: 'Survey',
          durationDays: 5,
          startNoEarlierThan: null,
          percent: 60,
          completedOn: null,
        },
        {
          id: 'b',
          name: 'Report',
          durationDays: 3,
          startNoEarlierThan: null,
          percent: 0,
          completedOn: null,
        },
      ],
      links: [{ pred: 'a', succ: 'b' }],
    },
  ],
  ['2027-01-01'],
);

describe('weekly report email', () => {
  it('summarises the flags in the subject', () => {
    expect(reportSubject(report)).toBe(
      'Progress report, week of 11 Jan 2027: 1 red, 0 amber, 0 green',
    );
  });

  it('lists behind-plan work with a link to the programme', () => {
    const text = reportText(report, 'https://crm.example/', 'r1');
    expect(text).toContain('RED  ENG-2027-001 Example <script> project, Example & Sons Ltd');
    expect(text).toContain(
      '- Survey: planned to finish 8 Jan 2027, 60% done, 1 working day late (critical)',
    );
    expect(text).toContain('https://crm.example/engagements/e1/programme');
    expect(text).toContain('Open the report in the CRM: https://crm.example/reports/r1');
  });

  it('escapes names in the HTML version', () => {
    const html = reportHtml(report, 'https://crm.example', 'r1');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Example &lt;script&gt; project');
    expect(html).toContain('Example &amp; Sons Ltd');
    expect(html).toContain('href="https://crm.example/reports/r1"');
  });
});
