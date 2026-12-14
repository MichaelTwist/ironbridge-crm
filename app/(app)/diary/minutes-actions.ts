'use server';

import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { ASSISTANT_MODEL } from '@/lib/assistant/run';
import { draftMinutes, type MeetingContext } from '@/lib/assistant/minutes';
import { dbErrorState, isUuid } from '@/lib/data/db';
import {
  chosenActions,
  cleanTranscript,
  DAILY_MINUTES_LIMIT,
  MAX_FILE_BYTES,
  MAX_MINUTES_CHARS,
  MAX_TRANSCRIPT_CHARS,
  MIN_TRANSCRIPT_CHARS,
  transcriptFromFile,
} from '@/lib/minutes';
import { formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate, londonToUtc } from '@/lib/time';
import type { Session } from '@/lib/auth/session';

type Db = Awaited<ReturnType<typeof supabaseServer>>;

const ENTRY_SELECT =
  'id, title, starts_at, organisation_id, contact_id, engagement_id, organisation:organisation!diary_entry_tenant_id_organisation_id_fkey(name), contact:contact!diary_entry_tenant_id_contact_id_fkey(first_name, last_name), engagement:engagement!diary_entry_tenant_id_engagement_id_fkey(ref, title)';

async function meetingFor(db: Db, id: string, session: Session) {
  const { data } = await db.from('diary_entry').select(ENTRY_SELECT).eq('id', id).maybeSingle();
  if (!data) return null;
  const context: MeetingContext = {
    title: data.title,
    starts_at: data.starts_at,
    organisation: data.organisation?.name ?? null,
    contact: data.contact ? `${data.contact.first_name} ${data.contact.last_name}` : null,
    engagement: data.engagement ? `${data.engagement.ref} ${data.engagement.title}` : null,
    writer: session.displayName,
  };
  return { entry: data, context };
}

/** The diary entry page, and the company, contact and engagement pages its notes show on. */
function refresh(entry: {
  id: string;
  organisation_id: string | null;
  contact_id: string | null;
  engagement_id: string | null;
}) {
  revalidatePath(`/diary/${entry.id}`);
  if (entry.organisation_id) revalidatePath(`/organisations/${entry.organisation_id}`);
  if (entry.contact_id) revalidatePath(`/contacts/${entry.contact_id}`);
  if (entry.engagement_id) revalidatePath(`/engagements/${entry.engagement_id}`);
}

async function overDailyLimit(db: Db, session: Session): Promise<boolean> {
  const since = londonToUtc(londonDate(new Date().toISOString()))!;
  const { count } = await db
    .from('meeting_minutes')
    .select('id', { count: 'exact', head: true })
    .eq('created_by', session.userId)
    .gte('created_at', since);
  return (count ?? 0) >= DAILY_MINUTES_LIMIT;
}

const LIMIT_MESSAGE = `You've had ${DAILY_MINUTES_LIMIT} sets of minutes drafted today, which is the daily limit. It resets at midnight.`;

/** Has Rivet draft minutes from a saved transcript, and saves the draft as a proposal. */
async function draftAndSave(
  db: Db,
  session: Session,
  meeting: NonNullable<Awaited<ReturnType<typeof meetingFor>>>,
  transcript: { id: string; body: string },
): Promise<string | null> {
  const result = await draftMinutes(meeting.context, transcript.body);
  if (!result.ok) return result.error;
  const { error } = await db.from('meeting_minutes').insert({
    tenant_id: session.tenantId,
    diary_entry_id: meeting.entry.id,
    transcript_id: transcript.id,
    draft: result.draft,
    model: ASSISTANT_MODEL,
    input_tokens: result.inputTokens,
    output_tokens: result.outputTokens,
    created_by: session.userId,
  });
  if (error) {
    console.error(`[minutes] could not save the draft: ${error.code}`);
    return "The draft couldn't be saved. Try again in a moment.";
  }
  return null;
}

/** Saves a pasted or uploaded transcript on a diary entry, then has Rivet draft the minutes. */
export async function addTranscript(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const id = formData.get('diary_entry_id');
  if (!isUuid(id)) return { error: 'That diary entry no longer exists.' };
  const pasted = String(formData.get('transcript') ?? '');
  const keep = { transcript: pasted.slice(0, MAX_TRANSCRIPT_CHARS + 1000) };
  if (formData.get('people_told') !== 'on') {
    return {
      error: 'Confirm that everyone in the meeting knew it was being transcribed.',
      fieldErrors: { people_told: 'Tick this to go on' },
      values: keep,
    };
  }

  let body: string;
  let source: 'pasted' | 'uploaded' = 'pasted';
  let fileName: string | null = null;
  const file = formData.get('file');
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) {
      return { error: 'That file is too large. The limit is 1.5 MB.', values: keep };
    }
    const read = transcriptFromFile(file.name, await file.text());
    if ('error' in read)
      return { error: read.error, fieldErrors: { file: read.error }, values: keep };
    body = read.text;
    source = 'uploaded';
    fileName = file.name.slice(0, 200);
  } else {
    body = cleanTranscript(pasted);
  }
  if (body.length < MIN_TRANSCRIPT_CHARS) {
    return {
      error: 'Paste the transcript, or choose a transcript file.',
      fieldErrors: { transcript: 'Paste the transcript here, or choose a file below' },
      values: keep,
    };
  }
  if (body.length > MAX_TRANSCRIPT_CHARS) {
    return {
      error: `That transcript is longer than HQ takes (${MAX_TRANSCRIPT_CHARS.toLocaleString('en-GB')} characters). Split it into parts.`,
      values: keep,
    };
  }

  const db = await supabaseServer();
  if (await overDailyLimit(db, session)) return { error: LIMIT_MESSAGE, values: keep };
  const meeting = await meetingFor(db, id, session);
  if (!meeting) return { error: 'That diary entry no longer exists.' };

  const { data: saved, error } = await db
    .from('meeting_transcript')
    .insert({
      tenant_id: session.tenantId,
      diary_entry_id: id,
      source,
      file_name: fileName,
      body,
      people_told: true,
    })
    .select('id')
    .single();
  if (error || !saved) {
    if (error?.message.includes("Don't record")) {
      return { error: `${error.message}.`, values: keep };
    }
    return { ...dbErrorState(error!, 'transcript'), values: keep };
  }

  const problem = await draftAndSave(db, session, meeting, { id: saved.id, body });
  refresh(meeting.entry);
  if (problem) {
    return {
      error: `The transcript is saved, but ${problem.charAt(0).toLowerCase()}${problem.slice(1)} Use "Draft again" to retry.`,
    };
  }
  return null;
}

/** Drafts the minutes again from the saved transcript (after a failure, or after Dismiss). */
export async function draftAgain(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const transcriptId = formData.get('transcript_id');
  if (!isUuid(transcriptId)) return { error: 'That transcript has been deleted.' };
  const db = await supabaseServer();
  const { data: t } = await db
    .from('meeting_transcript')
    .select('id, body, diary_entry_id')
    .eq('id', transcriptId)
    .maybeSingle();
  if (!t) return { error: 'That transcript has been deleted.' };
  const { count } = await db
    .from('meeting_minutes')
    .select('id', { count: 'exact', head: true })
    .eq('diary_entry_id', t.diary_entry_id)
    .eq('status', 'proposed');
  if ((count ?? 0) > 0) return { error: 'There is already a draft waiting below.' };
  if (await overDailyLimit(db, session)) return { error: LIMIT_MESSAGE };
  const meeting = await meetingFor(db, t.diary_entry_id, session);
  if (!meeting) return { error: 'That diary entry no longer exists.' };
  const problem = await draftAndSave(db, session, meeting, t);
  refresh(meeting.entry);
  return problem ? { error: problem } : null;
}

/** Files the (edited) minutes as a meeting note, and each ticked action as a diary task. */
export async function confirmMinutes(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const fields = formObject(formData);
  const id = fields.minutes_id;
  if (!isUuid(id)) return { error: 'Those minutes no longer exist.' };
  const body = (fields.body ?? '').trim();
  if (!body) {
    return {
      error: 'The minutes are empty.',
      fieldErrors: { body: 'Minutes are required' },
      values: fields,
    };
  }
  if (body.length > MAX_MINUTES_CHARS) {
    return {
      error: `Keep the minutes under ${MAX_MINUTES_CHARS.toLocaleString('en-GB')} characters.`,
      fieldErrors: { body: `Keep this under ${MAX_MINUTES_CHARS} characters` },
      values: fields,
    };
  }
  const db = await supabaseServer();
  const { error } = await db.rpc('confirm_meeting_minutes', {
    p_id: id,
    p_body: body,
    p_actions: chosenActions(fields),
  });
  if (error) {
    if (error.code === 'P0002' || error.message.includes('already been decided')) {
      return { error: `${error.message}. Reload the page.` };
    }
    return { ...dbErrorState(error, 'minutes'), values: fields };
  }
  const { data: entry } = await db
    .from('meeting_minutes')
    .select(
      'diary_entry:diary_entry!meeting_minutes_tenant_id_diary_entry_id_fkey(id, organisation_id, contact_id, engagement_id)',
    )
    .eq('id', id)
    .maybeSingle();
  if (entry?.diary_entry) refresh(entry.diary_entry);
  revalidatePath('/diary');
  return null;
}

export async function dismissMinutes(formData: FormData) {
  await requireWriter();
  const id = formData.get('minutes_id');
  const back = formData.get('diary_entry_id');
  if (!isUuid(id) || !isUuid(back)) return;
  const db = await supabaseServer();
  const { error } = await db.rpc('dismiss_meeting_minutes', { p_id: id });
  if (error && error.code !== 'P0002')
    throw new Error(`Could not dismiss the draft (${error.code})`);
  revalidatePath(`/diary/${back}`);
}

/** Deletes a transcript before its 90 days are up. Minutes already filed stay. */
export async function deleteTranscript(formData: FormData) {
  await requireWriter();
  const id = formData.get('transcript_id');
  const back = formData.get('diary_entry_id');
  if (!isUuid(id) || !isUuid(back)) return;
  const db = await supabaseServer();
  const { error } = await db.from('meeting_transcript').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the transcript (${error.code})`);
  revalidatePath(`/diary/${back}`);
}
