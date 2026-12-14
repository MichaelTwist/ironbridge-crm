import { z } from 'zod';
import { formatDate, formatPlainDate } from './time';

/**
 * Meeting minutes from transcripts: reading transcript files, the shape of Rivet's draft, and
 * turning a draft into the note that is filed. Pure functions, unit-tested.
 */

/** The database refuses more (meeting_transcript.body). About 50,000 words: several hours. */
export const MAX_TRANSCRIPT_CHARS = 300_000;
export const MIN_TRANSCRIPT_CHARS = 20;
/** How long a transcript is kept (the database sets it: app.transcript_retention()). */
export const TRANSCRIPT_DAYS = 90;
/** Drafts per person per day, so the cost stays predictable. */
export const DAILY_MINUTES_LIMIT = Number(process.env.MINUTES_DAILY_LIMIT ?? 20);
/** The largest file accepted (a .vtt has timings around the words, so it is bigger than the text). */
export const MAX_FILE_BYTES = 1_500_000;
/** A note's limit (note.body). */
export const MAX_MINUTES_CHARS = 10_000;
export const MAX_ACTIONS = 25;

/** Rivet's draft. Stored as drafted (meeting_minutes.draft). */
export const minutesDraftSchema = z.object({
  summary: z
    .string()
    .describe('What the meeting covered and where it landed: 2 to 6 sentences, UK English.'),
  decisions: z
    .array(z.string())
    .describe('Each decision clearly agreed in the meeting, one sentence each. Empty if none.'),
  actions: z
    .array(
      z.object({
        text: z
          .string()
          .describe('What is to be done, starting with a verb, under 150 characters.'),
        owner: z
          .string()
          .nullable()
          .describe('Who said they would do it, as named in the transcript, or null if unclear.'),
        due_date: z
          .string()
          .nullable()
          .describe(
            'YYYY-MM-DD only if a date or day was said (work it out from the meeting date), otherwise null.',
          ),
        quote: z
          .string()
          .describe(
            'The words in the transcript this action comes from, copied exactly, under 200 characters.',
          ),
      }),
    )
    .describe('Actions people agreed to take. Empty if none.'),
  unclear: z
    .array(z.string())
    .describe(
      'Anything that sounded agreed but was ambiguous (no owner, no date, contradicted later). Empty if none.',
    ),
});
export type MinutesDraft = z.infer<typeof minutesDraftSchema>;

/** Normalise a pasted or extracted transcript: line endings, stray spaces, long blank runs. */
export function cleanTranscript(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const TIMING = /^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s+-->\s+\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}/;
const VOICE = /^<v(?:\.[^\s>]+)*\s+([^>]+)>([\s\S]*?)(?:<\/v>)?$/;

/**
 * A WebVTT transcript (as Teams downloads it) as plain "Name: words" lines. Timings, cue numbers
 * and NOTE blocks are dropped; a speaker's consecutive cues are joined into one line.
 */
export function vttToText(vtt: string): string {
  const blocks = vtt.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  const lines: { speaker: string | null; text: string }[] = [];
  for (const block of blocks) {
    const rows = block.split('\n').map((r) => r.trim());
    const at = rows.findIndex((r) => TIMING.test(r));
    if (at < 0) continue; // the WEBVTT header, NOTE, STYLE and REGION blocks
    const cue = rows
      .slice(at + 1)
      .filter(Boolean)
      .join(' ');
    if (!cue) continue;
    const voice = VOICE.exec(cue);
    const speaker = voice ? voice[1]!.trim() : null;
    const text = (voice ? voice[2]! : cue)
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const last = lines.at(-1);
    if (last && last.speaker === speaker) last.text += ` ${text}`;
    else lines.push({ speaker, text });
  }
  return lines.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text)).join('\n');
}

export type TranscriptFile = { text: string } | { error: string };

/** The text of an uploaded transcript file: .vtt is converted, .txt and .md are used as they are. */
export function transcriptFromFile(name: string, content: string): TranscriptFile {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  if (ext === 'vtt') return { text: cleanTranscript(vttToText(content)) };
  if (ext === 'txt' || ext === 'md') return { text: cleanTranscript(content) };
  if (ext === 'docx') {
    return {
      error:
        'Word files can’t be read yet. In Teams, download the transcript as .vtt instead, or open it in Word, copy everything and paste it here.',
    };
  }
  return { error: 'Upload a .vtt or .txt transcript file, or paste the text instead.' };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = (v: unknown): v is string =>
  typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** An action line in the filed minutes, e.g. "Send the plan (Mike, by 15 Jan 2027)". */
export function actionLine(a: { text: string; owner: string | null; due_date: string | null }) {
  const bits = [a.owner?.trim(), isIsoDate(a.due_date) ? `by ${formatPlainDate(a.due_date)}` : null]
    .filter(Boolean)
    .join(', ');
  return bits ? `${a.text.trim()} (${bits})` : a.text.trim();
}

/**
 * The minutes as the text of the meeting note. The person edits this before Confirm, so it is
 * plain text with simple headings and "- " bullets, which the notes panel shows as written.
 */
export function minutesText(
  draft: MinutesDraft,
  meeting: { title: string; starts_at: string },
): string {
  const parts = [
    `Minutes: ${meeting.title} (${formatDate(meeting.starts_at)})`,
    '',
    'Summary',
    draft.summary.trim(),
  ];
  const list = (heading: string, items: string[]) => {
    const kept = items.map((i) => i.trim()).filter(Boolean);
    if (kept.length) parts.push('', heading, ...kept.map((i) => `- ${i}`));
  };
  list('Decisions', draft.decisions);
  list('Actions', draft.actions.map(actionLine));
  list('Not clear from the transcript', draft.unclear);
  parts.push('', 'Drafted by Rivet from the meeting transcript, and checked before filing.');
  return parts.join('\n').slice(0, MAX_MINUTES_CHARS);
}

/** The actions a person ticked on the Confirm form, as the database function takes them. */
export type ChosenAction = { title: string; owner: string | null; due_date: string | null };

/** Reads action_N_keep / _title / _owner / _due fields from the Confirm form. */
export function chosenActions(fields: Record<string, string>): ChosenAction[] {
  const out: ChosenAction[] = [];
  for (let i = 0; i < MAX_ACTIONS; i++) {
    if (fields[`action_${i}_keep`] !== 'on') continue;
    const title = (fields[`action_${i}_title`] ?? '').trim().slice(0, 200);
    if (!title) continue;
    const owner = (fields[`action_${i}_owner`] ?? '').trim().slice(0, 100) || null;
    const due = (fields[`action_${i}_due`] ?? '').trim();
    out.push({ title, owner, due_date: isIsoDate(due) ? due : null });
  }
  return out;
}
