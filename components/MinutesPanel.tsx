import { ActionForm, Checkbox, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { Badge, dangerButton, Empty, Field, fieldClass, Panel, quietButton } from '@/components/ui';
import { assistantConfigured } from '@/lib/assistant/run';
import { must } from '@/lib/data/db';
import { minutesDraftSchema, minutesText, TRANSCRIPT_DAYS } from '@/lib/minutes';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatPlainDate, formatTime } from '@/lib/time';
import {
  addTranscript,
  confirmMinutes,
  deleteTranscript,
  dismissMinutes,
  draftAgain,
} from '@/app/(app)/diary/minutes-actions';

const SOURCE: Record<string, string> = {
  pasted: 'Pasted',
  uploaded: 'Uploaded',
  teams: 'From Teams',
};

/**
 * Meeting minutes on a diary entry: add a transcript, check and confirm Rivet's draft, and see
 * what was decided. The minutes themselves are filed as a note (see the Notes panel).
 */
export async function MinutesPanel({
  entry,
  canWrite,
  blockedBy,
}: {
  entry: { id: string; title: string; starts_at: string };
  canWrite: boolean;
  /** The "Don't record" company or engagement this meeting is linked to, if any. */
  blockedBy: string | null;
}) {
  const db = await supabaseServer();
  const [transcripts, minutes, users] = await Promise.all([
    db
      .from('meeting_transcript')
      .select('id, source, file_name, body, delete_after, created_at, created_by')
      .eq('diary_entry_id', entry.id)
      .order('created_at', { ascending: false }),
    db
      .from('meeting_minutes')
      .select('id, status, draft, transcript_id, task_ids, decided_at, decided_by, created_at')
      .eq('diary_entry_id', entry.id)
      .order('created_at', { ascending: false })
      .limit(20),
    db.from('app_user').select('id, display_name'),
  ]);
  const ts = must(transcripts, 'transcripts');
  const ms = must(minutes, 'minutes');
  const names = new Map(must(users, 'users').map((u) => [u.id, u.display_name]));
  const who = (id: string | null) => names.get(id ?? '') ?? 'Someone';
  const proposed = ms.find((m) => m.status === 'proposed');
  const draft = proposed ? minutesDraftSchema.safeParse(proposed.draft) : null;
  const decided = ms.filter((m) => m.status !== 'proposed');
  const configured = assistantConfigured();

  return (
    <Panel title="Meeting minutes">
      <p className="mb-4 text-sm text-muted">
        Add the meeting’s transcript and Rivet drafts the minutes and actions. Nothing is filed
        until you check the draft and press Confirm. Transcripts are deleted after {TRANSCRIPT_DAYS}{' '}
        days; the confirmed minutes stay as a note.
      </p>

      {blockedBy && (
        <p className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {blockedBy} is marked “Don’t record”, so transcripts can’t be added for this meeting. You
          can still write notes below.
        </p>
      )}

      {proposed && draft?.success && canWrite && (
        <section
          aria-labelledby="draft-heading"
          className="mb-6 rounded-tile border border-line p-4"
        >
          <h3 id="draft-heading" className="mb-1 font-semibold">
            Rivet’s draft: check it, then confirm
          </h3>
          <p className="mb-4 text-sm text-muted">
            Drafted {formatDate(proposed.created_at)} {formatTime(proposed.created_at)}. Edit the
            minutes as you need. Each ticked action becomes a task in the diary on its due date (a
            week after the meeting if none was said).
          </p>
          {draft.data.unclear.length > 0 && (
            <div className="mb-4 rounded-tile bg-amber-soft px-3 py-2 text-sm text-amber">
              <p className="font-medium">Rivet wasn’t sure about:</p>
              <ul className="list-disc pl-5">
                {draft.data.unclear.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </div>
          )}
          <ActionForm action={confirmMinutes} className="space-y-4">
            <input type="hidden" name="minutes_id" value={proposed.id} />
            <TextArea
              name="body"
              label="Minutes"
              rows={14}
              defaultValue={minutesText(draft.data, entry)}
              required
            />
            {draft.data.actions.length > 0 && (
              <fieldset className="space-y-4">
                <legend className="text-sm font-medium">Actions to add to the diary</legend>
                {draft.data.actions.slice(0, 25).map((a, i) => (
                  <div key={i} className="rounded-tile border border-line p-3">
                    <Checkbox
                      name={`action_${i}_keep`}
                      label="Add as a diary task"
                      defaultChecked
                    />
                    <div className="mt-3 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
                      <TextInput
                        name={`action_${i}_title`}
                        label="Action"
                        defaultValue={a.text}
                        required
                      />
                      <TextInput name={`action_${i}_owner`} label="Owner" defaultValue={a.owner} />
                      <TextInput
                        name={`action_${i}_due`}
                        label="Due"
                        type="date"
                        defaultValue={a.due_date}
                      />
                    </div>
                    {a.quote && (
                      <p className="mt-2 text-xs text-muted">From the transcript: “{a.quote}”</p>
                    )}
                  </div>
                ))}
              </fieldset>
            )}
            <SubmitButton>Confirm and file</SubmitButton>
          </ActionForm>
          <form action={dismissMinutes} className="mt-3">
            <input type="hidden" name="minutes_id" value={proposed.id} />
            <input type="hidden" name="diary_entry_id" value={entry.id} />
            <button type="submit" className={quietButton}>
              Dismiss the draft
            </button>
          </form>
        </section>
      )}

      {canWrite && !blockedBy && configured && (
        <details className="mb-6" open={ts.length === 0}>
          <summary className="cursor-pointer text-sm font-medium text-network">
            Add a meeting transcript
          </summary>
          <ActionForm action={addTranscript} className="mt-3 space-y-4">
            <input type="hidden" name="diary_entry_id" value={entry.id} />
            <TextArea
              name="transcript"
              label="Paste the transcript"
              rows={8}
              hint="From Teams (Recap, then Transcript, then copy), Word’s Transcribe, or any other transcript."
            />
            <Field
              name="file"
              label="Or upload a transcript file (optional)"
              hint="A .vtt file (Teams: Recap, Transcript, Download as .vtt) or a .txt file, up to 1.5 MB."
            >
              <input
                id="file"
                name="file"
                type="file"
                accept=".vtt,.txt,.md,text/vtt,text/plain"
                className={fieldClass}
              />
            </Field>
            <Checkbox
              name="people_told"
              label="Everyone in the meeting knew it was being transcribed, and why"
              hint="Required. HQ records that you confirmed this."
            />
            <SubmitButton>Save and draft minutes</SubmitButton>
            <p className="text-xs text-muted">
              Rivet takes up to a minute. The transcript is sent to Anthropic (Claude) to draft the
              minutes, and is deleted from HQ after {TRANSCRIPT_DAYS} days.
            </p>
          </ActionForm>
        </details>
      )}
      {canWrite && !blockedBy && !configured && (
        <p className="mb-4 text-sm text-muted">
          Rivet isn’t switched on yet, so minutes can’t be drafted.
        </p>
      )}

      <h3 className="mb-2 text-sm font-semibold">Transcripts</h3>
      {ts.length === 0 ? (
        <Empty>No transcripts.</Empty>
      ) : (
        <ul className="mb-6 space-y-3">
          {ts.map((t) => (
            <li key={t.id} className="rounded-tile border border-line p-3 text-sm">
              <p>
                {SOURCE[t.source] ?? t.source}
                {t.file_name ? ` (${t.file_name})` : ''} by {who(t.created_by)},{' '}
                {formatDate(t.created_at)} {formatTime(t.created_at)}. Deleted automatically on{' '}
                {formatPlainDate(t.delete_after.slice(0, 10))}.
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-network">Show the transcript</summary>
                <pre className="mt-2 max-h-96 overflow-auto rounded-tile bg-paper p-3 font-sans text-sm whitespace-pre-wrap">
                  {t.body}
                </pre>
              </details>
              {canWrite && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {!proposed && configured && (
                    <ActionForm action={draftAgain} className="">
                      <input type="hidden" name="transcript_id" value={t.id} />
                      <SubmitButton>Draft again</SubmitButton>
                    </ActionForm>
                  )}
                  <form action={deleteTranscript}>
                    <input type="hidden" name="transcript_id" value={t.id} />
                    <input type="hidden" name="diary_entry_id" value={entry.id} />
                    <button type="submit" className={dangerButton}>
                      Delete transcript
                    </button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-semibold">Drafts decided</h3>
          <ul className="space-y-2 text-sm">
            {decided.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2">
                <Badge tone={m.status === 'confirmed' ? 'green' : 'closed'}>
                  {m.status === 'confirmed' ? 'Confirmed' : 'Dismissed'}
                </Badge>
                <span>
                  by {who(m.decided_by)}, {formatDate(m.decided_at!)} {formatTime(m.decided_at!)}
                  {m.status === 'confirmed' &&
                    `: filed as a note${m.task_ids.length ? `, with ${m.task_ids.length} diary task${m.task_ids.length === 1 ? '' : 's'}` : ''}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
