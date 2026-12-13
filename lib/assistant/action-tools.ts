import 'server-only';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { isUuid } from '@/lib/data/db';
import type { supabaseServer } from '@/lib/supabase/server';
import { londonToUtc } from '@/lib/time';
import {
  cancelSummary,
  emailSummary,
  isPlainEmail,
  MAX_PROPOSALS,
  moveSummary,
  movedEnd,
  overlaps,
  type DiarySnapshot,
  type Proposal,
} from './proposals';
import type { ToolLog } from './tools';

/**
 * Tools that PROPOSE. None of them writes to the CRM: each checks the record (as the signed-in
 * person, so row-level security applies) and adds a proposal to the list for this answer. The
 * proposals are saved with the answer and shown as cards; a diary change happens only when the
 * person presses Confirm (public.assistant_apply), and an email is only ever a draft.
 *
 * Given only to people who can write (admins and members). A viewer's Ask stays read-only.
 *
 * Later, other proposal tools (for example drafting marketing copy from a brief) can be added
 * here in the same way: check, describe, and wait for a person.
 */

type Db = Awaited<ReturnType<typeof supabaseServer>>;

const json = (v: unknown) => JSON.stringify(v);
const summary = (input: unknown) => JSON.stringify(input).slice(0, 80);
const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const NOT_DONE =
  'Not done yet: it appears as a card under your reply, and happens only if the person presses Confirm.';

const ukTime = (label: string) =>
  z
    .string()
    .regex(LOCAL_TIME, `${label} must be UK time as YYYY-MM-DDTHH:MM`)
    .describe(`${label} in UK local time, YYYY-MM-DDTHH:MM (for example 2026-12-17T10:00)`);

export function actionTools(db: Db, log: ToolLog, proposals: Proposal[]) {
  const logged =
    <I>(name: string, fn: (input: I) => Promise<string>) =>
    async (input: I) => {
      log.push({ tool: name, input: summary(input) });
      if (proposals.length >= MAX_PROPOSALS) {
        return json({ error: `No more than ${MAX_PROPOSALS} proposals in one reply.` });
      }
      return fn(input);
    };
  const nextRef = () => `P${proposals.length + 1}`;

  /** One proposal per diary entry per reply: a later one replaces an earlier one. */
  const replaceFor = (diaryId: string) => {
    const i = proposals.findIndex((p) => p.diary_entry_id === diaryId && p.kind !== 'email_draft');
    if (i >= 0) proposals.splice(i, 1);
  };

  async function diaryEntry(id: string) {
    if (!isUuid(id)) return null;
    const { data } = await db
      .from('diary_entry')
      .select('id, title, starts_at, ends_at, all_day, updated_at, done_at')
      .eq('id', id)
      .maybeSingle();
    return data;
  }

  return [
    betaZodTool({
      name: 'propose_diary_move',
      description:
        'Propose moving one diary entry to a new time. Nothing changes until the person presses Confirm on the card. Look the entry up first (list_diary or search_crm) and take its id from its link. If no end is given, it keeps its length. Returns any entries the new time would clash with.',
      inputSchema: z.object({
        diary_entry_id: z.string().describe('The id at the end of the entry link /diary/<id>'),
        new_start: ukTime('New start'),
        new_end: ukTime('New end').optional(),
        reason: z.string().max(300).optional().describe('Short reason, shown to the person'),
      }),
      run: logged('propose_diary_move', async ({ diary_entry_id, new_start, new_end, reason }) => {
        const d = await diaryEntry(diary_entry_id);
        if (!d) return json({ error: 'No diary entry with that id that you can see' });
        const startsAt = londonToUtc(new_start);
        const givenEnd = new_end ? londonToUtc(new_end) : null;
        if (!startsAt || (new_end && !givenEnd)) {
          return json({ error: 'Times must be real UK dates and times, YYYY-MM-DDTHH:MM' });
        }
        const before: DiarySnapshot = {
          title: d.title,
          starts_at: d.starts_at,
          ends_at: d.ends_at,
          all_day: d.all_day,
          updated_at: d.updated_at,
        };
        const endsAt = movedEnd(before, startsAt, givenEnd);
        if (endsAt && endsAt < startsAt) return json({ error: 'The end must be after the start' });
        if (startsAt === d.starts_at && endsAt === d.ends_at) {
          return json({ error: 'That is already when it is' });
        }

        // Anything else in the diary at the new time (other than entries being moved away).
        const dayStart = new Date(Date.parse(startsAt) - 12 * 3_600_000).toISOString();
        const dayEnd = new Date(Date.parse(endsAt ?? startsAt) + 12 * 3_600_000).toISOString();
        const { data: near } = await db
          .from('diary_entry')
          .select('id, title, starts_at, ends_at, all_day')
          .gte('starts_at', dayStart)
          .lt('starts_at', dayEnd)
          .neq('id', d.id)
          .limit(100);
        const leaving = new Set(
          proposals.filter((p) => p.kind !== 'email_draft').map((p) => p.diary_entry_id),
        );
        const clashes = (near ?? [])
          .filter((n) => !n.all_day && !leaving.has(n.id))
          .filter((n) => overlaps(n, { starts_at: startsAt, ends_at: endsAt }))
          .map((n) => ({ title: n.title, starts: n.starts_at, link: `/diary/${n.id}` }));

        replaceFor(d.id);
        const ref = nextRef();
        proposals.push({
          ref,
          kind: 'move_diary',
          summary: moveSummary(before, startsAt, endsAt),
          reason: reason?.trim() || null,
          diary_entry_id: d.id,
          contact_id: null,
          before,
          after: { starts_at: startsAt, ends_at: endsAt },
          email: null,
        });
        return json({ proposal: ref, summary: proposals.at(-1)!.summary, clashes, note: NOT_DONE });
      }),
    }),

    betaZodTool({
      name: 'propose_diary_cancel',
      description:
        'Propose cancelling one diary entry (removing it from the diary). Nothing changes until the person presses Confirm on the card. Use for "clear my diary": one proposal per entry. Take the id from the entry link.',
      inputSchema: z.object({
        diary_entry_id: z.string().describe('The id at the end of the entry link /diary/<id>'),
        reason: z.string().max(300).optional().describe('Short reason, shown to the person'),
      }),
      run: logged('propose_diary_cancel', async ({ diary_entry_id, reason }) => {
        const d = await diaryEntry(diary_entry_id);
        if (!d) return json({ error: 'No diary entry with that id that you can see' });
        const before: DiarySnapshot = {
          title: d.title,
          starts_at: d.starts_at,
          ends_at: d.ends_at,
          all_day: d.all_day,
          updated_at: d.updated_at,
        };
        replaceFor(d.id);
        const ref = nextRef();
        proposals.push({
          ref,
          kind: 'cancel_diary',
          summary: cancelSummary(before),
          reason: reason?.trim() || null,
          diary_entry_id: d.id,
          contact_id: null,
          before,
          after: null,
          email: null,
        });
        return json({ proposal: ref, summary: proposals.at(-1)!.summary, note: NOT_DONE });
      }),
    }),

    betaZodTool({
      name: 'draft_email',
      description:
        "Draft an email to one contact in the CRM, for example to tell them a meeting is moving. The CRM never sends it: the person opens the draft in their own email app, checks it and sends it themselves. The address comes from the contact's record. Refused for anyone marked do not contact or with no email address.",
      inputSchema: z.object({
        contact_id: z.string().describe('The id at the end of the contact link /contacts/<id>'),
        subject: z.string().min(1).max(200),
        body: z
          .string()
          .min(1)
          .max(5000)
          .describe('Plain text, UK English, signed off with the name of the person you help'),
      }),
      run: logged('draft_email', async ({ contact_id, subject, body }) => {
        if (!isUuid(contact_id)) return json({ error: 'Not a contact id' });
        const { data: c } = await db
          .from('contact')
          .select('id, first_name, last_name, email, do_not_contact, archived_at')
          .eq('id', contact_id)
          .maybeSingle();
        if (!c) return json({ error: 'No contact with that id that you can see' });
        const name = `${c.first_name} ${c.last_name}`;
        if (c.do_not_contact) {
          return json({ error: `${name} is marked do not contact. No draft made.` });
        }
        if (c.archived_at) return json({ error: `${name} is archived. No draft made.` });
        if (!c.email || !isPlainEmail(c.email)) {
          return json({ error: `${name} has no usable email address in the CRM. No draft made.` });
        }
        const email = { to_name: name, to_email: c.email, subject: subject.trim(), body };
        const ref = nextRef();
        proposals.push({
          ref,
          kind: 'email_draft',
          summary: emailSummary(email),
          reason: null,
          diary_entry_id: null,
          contact_id: c.id,
          before: null,
          after: null,
          email,
        });
        return json({
          draft: ref,
          to: name,
          note: 'Shown as a draft under your reply. The CRM does not send it; the person sends it from their own email.',
        });
      }),
    }),
  ];
}
