import { describe, expect, it } from 'vitest';
import {
  actionLine,
  chosenActions,
  cleanTranscript,
  minutesDraftSchema,
  minutesText,
  transcriptFromFile,
  vttToText,
} from './minutes';

const VTT = `WEBVTT

NOTE produced by Teams

1
00:00:01.000 --> 00:00:04.200
<v Sam Example>Morning, shall we start with the order process?</v>

2
00:00:04.500 --> 00:00:07.000
<v Sam Example>It's where most of the delays are.</v>

3
00:00:07.100 --> 00:00:10.000
<v Mike Twist>Agreed. I'll send the plan by Friday.</v>

4
00:00:10.500 --> 00:00:12.000
Thanks everyone.
`;

describe('vttToText', () => {
  it('keeps speakers and words, drops timings, numbers and notes, and joins a speaker’s cues', () => {
    expect(vttToText(VTT)).toBe(
      [
        "Sam Example: Morning, shall we start with the order process? It's where most of the delays are.",
        "Mike Twist: Agreed. I'll send the plan by Friday.",
        'Thanks everyone.',
      ].join('\n'),
    );
  });

  it('copes with Windows line endings, hour-less timings and voice classes', () => {
    const vtt = 'WEBVTT\r\n\r\n00:01.000 --> 00:02.000\r\n<v.loud Pat>Hello <b>there</b>\r\n';
    expect(vttToText(vtt)).toBe('Pat: Hello there');
  });
});

describe('transcriptFromFile', () => {
  it('converts .vtt and keeps .txt as written', () => {
    expect(transcriptFromFile('Meeting.VTT', VTT)).toEqual({
      text: expect.stringContaining('Mike Twist: Agreed.'),
    });
    expect(transcriptFromFile('notes.txt', 'Sam: hello\r\n\r\n\r\n\r\nMike: hi  ')).toEqual({
      text: 'Sam: hello\n\nMike: hi',
    });
  });

  it('explains what to do with a Word file or anything else', () => {
    expect(transcriptFromFile('Meeting.docx', '')).toEqual({
      error: expect.stringContaining('.vtt'),
    });
    expect(transcriptFromFile('recording.m4a', '')).toEqual({
      error: expect.stringContaining('paste'),
    });
  });
});

describe('cleanTranscript', () => {
  it('trims and collapses long blank runs', () => {
    expect(cleanTranscript('  a\u00a0b \n\n\n\nc\n')).toBe('a b\n\nc');
  });
});

const draft = minutesDraftSchema.parse({
  summary: 'Reviewed the order process and agreed to map it first.',
  decisions: ['Map the as-is order process before anything else.'],
  actions: [
    {
      text: 'Send the plan',
      owner: 'Mike',
      due_date: '2027-01-15',
      quote: "I'll send the plan by Friday.",
    },
    { text: 'Book the follow-up', owner: null, due_date: null, quote: 'we should meet again' },
  ],
  unclear: ['Who will collect the order data.'],
});

describe('minutesText', () => {
  it('lays the draft out as a plain-text note', () => {
    expect(minutesText(draft, { title: 'Workshop', starts_at: '2027-01-12T10:00:00Z' })).toBe(
      [
        'Minutes: Workshop (Tue, 12 Jan 2027)',
        '',
        'Summary',
        'Reviewed the order process and agreed to map it first.',
        '',
        'Decisions',
        '- Map the as-is order process before anything else.',
        '',
        'Actions',
        '- Send the plan (Mike, by 15 Jan 2027)',
        '- Book the follow-up',
        '',
        'Not clear from the transcript',
        '- Who will collect the order data.',
        '',
        'Drafted by Rivet from the meeting transcript, and checked before filing.',
      ].join('\n'),
    );
  });

  it('leaves out empty sections', () => {
    const text = minutesText(
      { summary: 'A short catch-up.', decisions: [], actions: [], unclear: [' '] },
      { title: 'Call', starts_at: '2027-01-12T10:00:00Z' },
    );
    expect(text).not.toContain('Decisions');
    expect(text).not.toContain('Not clear');
  });
});

describe('actionLine', () => {
  it('ignores a due date that is not a real date', () => {
    expect(actionLine({ text: 'Call Sam', owner: null, due_date: 'next week' })).toBe('Call Sam');
  });
});

describe('chosenActions', () => {
  it('takes only ticked actions with a title, and only real dates', () => {
    expect(
      chosenActions({
        action_0_keep: 'on',
        action_0_title: ' Send the plan ',
        action_0_owner: 'Mike',
        action_0_due: '2027-01-15',
        action_1_title: 'Not ticked',
        action_2_keep: 'on',
        action_2_title: 'Book the follow-up',
        action_2_due: '2027-02-30x',
        action_3_keep: 'on',
        action_3_title: '   ',
      }),
    ).toEqual([
      { title: 'Send the plan', owner: 'Mike', due_date: '2027-01-15' },
      { title: 'Book the follow-up', owner: null, due_date: null },
    ]);
  });
});
