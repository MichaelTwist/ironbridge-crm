import Link from 'next/link';
import { ActionForm, SubmitButton, TextArea } from '@/components/ActionForm';
import { Badge, Empty, linkClass, Panel } from '@/components/ui';
import { must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { addNote, deleteNote } from '@/app/(app)/shared-actions';

type Target = 'organisation' | 'contact' | 'engagement';
type NoteTarget = Target | 'programme_task' | 'diary_entry';
const COLUMN = {
  organisation: 'organisation_id',
  contact: 'contact_id',
  engagement: 'engagement_id',
  programme_task: 'programme_task_id',
  diary_entry: 'diary_entry_id',
} as const;
const BASE = {
  organisation: '/organisations',
  contact: '/contacts',
  engagement: '/engagements',
} as const;

async function userNames(): Promise<Map<string, string>> {
  const supabase = await supabaseServer();
  const users = must(await supabase.from('app_user').select('id, display_name'), 'users');
  return new Map(users.map((u) => [u.id, u.display_name]));
}

export async function NotesPanel({
  target,
  recordId,
  canWrite,
  backPath,
  intro,
}: {
  target: NoteTarget;
  recordId: string;
  canWrite: boolean;
  /** The page to refresh after a change, when it isn't /<records>/<id> (plan items). */
  backPath?: string;
  intro?: string;
}) {
  const supabase = await supabaseServer();
  const notes = must(
    await supabase
      .from('note')
      .select('id, body, created_at, created_by')
      .eq(COLUMN[target], recordId)
      .order('created_at', { ascending: false })
      .limit(100),
    'notes',
  );
  // Meeting notes: written on a diary entry, shown on the company, contact and engagement it's
  // linked to.
  type Meeting = { id: string; title: string; starts_at: string } | null;
  const meetingNotes: {
    id: string;
    body: string;
    created_at: string;
    created_by: string | null;
    meeting: Meeting;
  }[] =
    target === 'organisation' || target === 'contact' || target === 'engagement'
      ? (must(
          await supabase
            .from('note')
            .select(
              'id, body, created_at, created_by, meeting:diary_entry!note_diary_entry_fkey!inner(id, title, starts_at)',
            )
            .eq(`meeting.${COLUMN[target]}`, recordId)
            .order('created_at', { ascending: false })
            .limit(100),
          'meeting notes',
        ) as unknown as typeof meetingNotes)
      : [];
  const all = [...notes.map((n) => ({ ...n, meeting: null as Meeting })), ...meetingNotes].sort(
    (a, b) => b.created_at.localeCompare(a.created_at),
  );
  const names = await userNames();
  const back = backPath ?? `${BASE[target as Target]}/${recordId}`;
  return (
    <Panel title="Notes">
      {intro && <p className="mb-3 text-sm text-muted">{intro}</p>}
      {canWrite && (
        <ActionForm action={addNote} className="mb-4 space-y-3">
          <input type="hidden" name="target" value={target} />
          <input type="hidden" name="record_id" value={recordId} />
          <input type="hidden" name="back" value={back} />
          <TextArea name="body" label="Add a note" required />
          <SubmitButton>Add note</SubmitButton>
        </ActionForm>
      )}
      {all.length === 0 ? (
        <Empty>No notes yet.</Empty>
      ) : (
        <ul className="space-y-3">
          {all.map((n) => (
            <li key={n.id} className="rounded-tile border border-line p-3">
              {n.meeting && (
                <p className="mb-1 text-xs font-medium text-muted">
                  From{' '}
                  <Link className={linkClass} href={`/diary/${n.meeting.id}`}>
                    {n.meeting.title}
                  </Link>
                  , {formatDate(n.meeting.starts_at)}
                </p>
              )}
              <p className="whitespace-pre-wrap">{n.body}</p>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
                <span>
                  {names.get(n.created_by ?? '') ?? 'Someone'} · {formatDate(n.created_at)}{' '}
                  {formatTime(n.created_at)}
                </span>
                {canWrite && (
                  <form action={deleteNote}>
                    <input type="hidden" name="id" value={n.id} />
                    <input type="hidden" name="back" value={back} />
                    <button type="submit" className="min-h-8 underline underline-offset-4">
                      Delete
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export async function DiaryPanel({
  target,
  recordId,
  canWrite,
}: {
  target: Target;
  recordId: string;
  canWrite: boolean;
}) {
  const supabase = await supabaseServer();
  const entries = must(
    await supabase
      .from('diary_entry')
      .select('id, kind, title, starts_at, all_day, done_at')
      .eq(COLUMN[target], recordId)
      .order('starts_at', { ascending: false })
      .limit(50),
    'diary entries',
  );
  return (
    <Panel
      title="Diary"
      actions={
        canWrite && (
          <Link
            className={`${linkClass} text-sm`}
            href={`/diary/new?${COLUMN[target]}=${recordId}`}
          >
            Add to diary
          </Link>
        )
      }
    >
      {entries.length === 0 ? (
        <Empty>Nothing in the diary for this record.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <Link className={linkClass} href={`/diary/${e.id}`}>
                {e.done_at ? <s>{e.title}</s> : e.title}
              </Link>
              <span className="flex items-center gap-2 text-sm text-muted">
                <Badge tone={e.kind}>{label(e.kind)}</Badge>
                {formatDate(e.starts_at)}
                {e.all_day ? '' : ` ${formatTime(e.starts_at)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The record's own change history, from the audit trail. */
export async function ActivityPanel({
  entityType,
  entityId,
}: {
  entityType: string;
  entityId: string;
}) {
  const supabase = await supabaseServer();
  const events = must(
    await supabase
      .from('audit_event')
      .select('id, occurred_at, actor_id, action, source, before, after')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .order('occurred_at', { ascending: false })
      .limit(50),
    'activity',
  );
  const names = await userNames();
  return (
    <Panel title="Activity">
      {events.length === 0 ? (
        <Empty>No activity yet.</Empty>
      ) : (
        <ol className="space-y-2 text-sm">
          {events.map((e) => (
            <li key={e.id}>
              <span className="font-medium">
                {e.actor_id
                  ? (names.get(e.actor_id) ?? 'Someone')
                  : e.source === 'system' && e.action === 'insert' && entityType === 'enquiry'
                    ? 'The website form'
                    : 'The CRM'}
              </span>{' '}
              {describe(e.action, e.before, e.after)}{' '}
              <span className="text-muted">
                · {formatDate(e.occurred_at)} {formatTime(e.occurred_at)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

const IGNORED = new Set(['updated_at', 'updated_by', 'created_at', 'created_by']);
function describe(action: string, before: unknown, after: unknown): string {
  if (action === 'insert') return 'created this';
  if (action === 'delete') return 'deleted this';
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const changed = Object.keys(a).filter(
    (k) => !IGNORED.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]),
  );
  if (changed.includes('archived_at')) return a.archived_at ? 'archived this' : 'restored this';
  if (changed.length === 0) return 'saved this';
  return `changed ${changed.map((k) => k.replace(/_id$/, '').replace(/_/g, ' ')).join(', ')}`;
}
