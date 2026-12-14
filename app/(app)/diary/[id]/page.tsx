import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Badge,
  dangerButton,
  Facts,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
import { MinutesPanel } from '@/components/MinutesPanel';
import { ActivityPanel, NotesPanel } from '@/components/RecordPanels';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime, londonDate } from '@/lib/time';
import { deleteDiaryEntry, setDiaryDone } from '../actions';
import { DiaryForm } from '../DiaryForm';

// Drafting minutes from a long transcript can take a minute or two.
export const maxDuration = 300;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DiaryEntryPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/diary/${id}`);
  const editing = (await searchParams).edit === '1' && session.canWrite;
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('diary_entry')
      .select(
        '*, organisation:organisation!diary_entry_tenant_id_organisation_id_fkey(id, name, no_recording), contact:contact!diary_entry_tenant_id_contact_id_fkey(id, first_name, last_name, organisation:organisation!contact_tenant_id_organisation_id_fkey(name, no_recording)), engagement:engagement!diary_entry_tenant_id_engagement_id_fkey(id, ref, title, no_recording)',
      )
      .eq('id', id)
      .maybeSingle(),
    'diary entry',
  );
  if (!e) notFound();
  const day = londonDate(e.starts_at);

  if (editing) {
    return (
      <>
        <PageHeader title={`Edit ${e.title}`} />
        <DiaryForm entry={e} />
      </>
    );
  }

  const when = e.all_day
    ? formatDate(e.starts_at)
    : `${formatDate(e.starts_at)}, ${formatTime(e.starts_at)}${e.ends_at ? ` to ${londonDate(e.ends_at) === londonDate(e.starts_at) ? formatTime(e.ends_at) : `${formatDate(e.ends_at)}, ${formatTime(e.ends_at)}`}` : ''}`;

  // A meeting with a "Don't record" company or engagement can't have a transcript (the database
  // refuses it too).
  const blockedBy = e.organisation?.no_recording
    ? e.organisation.name
    : e.engagement?.no_recording
      ? `${e.engagement.ref} ${e.engagement.title}`
      : e.contact?.organisation?.no_recording
        ? e.contact.organisation.name
        : null;
  const isMeeting = e.kind === 'meeting' || e.kind === 'call';

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href={`/diary?date=${day}`}>
          Diary
        </Link>
      </nav>
      <PageHeader
        title={e.title}
        eyebrow={
          <span className="flex items-center gap-2">
            <Badge tone={e.kind}>{label(e.kind)}</Badge>
            {e.done_at && <Badge tone="closed">Done</Badge>}
          </span>
        }
        actions={
          session.canWrite && (
            <>
              <Link href={`/diary/${id}?edit=1`} className={quietButton}>
                Edit
              </Link>
              <form action={setDiaryDone}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="done" value={e.done_at ? 'false' : 'true'} />
                <button type="submit" className={quietButton}>
                  {e.done_at ? 'Mark not done' : 'Mark done'}
                </button>
              </form>
              <form action={deleteDiaryEntry}>
                <input type="hidden" name="id" value={id} />
                <button type="submit" className={dangerButton}>
                  Delete
                </button>
              </form>
            </>
          )
        }
      />
      <Panel>
        <Facts
          items={[
            ['When', when],
            ['Where', e.location],
            [
              'Company',
              e.organisation && (
                <Link className={linkClass} href={`/organisations/${e.organisation.id}`}>
                  {e.organisation.name}
                </Link>
              ),
            ],
            [
              'Contact',
              e.contact && (
                <Link className={linkClass} href={`/contacts/${e.contact.id}`}>
                  {e.contact.first_name} {e.contact.last_name}
                </Link>
              ),
            ],
            [
              'Engagement',
              e.engagement && (
                <Link className={linkClass} href={`/engagements/${e.engagement.id}`}>
                  {e.engagement.ref} {e.engagement.title}
                </Link>
              ),
            ],
          ]}
        />
        {e.details && <p className="mt-4 whitespace-pre-wrap">{e.details}</p>}
      </Panel>
      {isMeeting && (
        <div id="minutes" className="mt-6 scroll-mt-40">
          <MinutesPanel entry={e} canWrite={session.canWrite} blockedBy={blockedBy} />
        </div>
      )}
      <div id="notes" className="mt-6 scroll-mt-40">
        <NotesPanel
          target="diary_entry"
          recordId={id}
          canWrite={session.canWrite}
          intro={
            e.organisation || e.contact || e.engagement
              ? 'Meeting notes also show on the linked company, contact and engagement, and Rivet reads them.'
              : 'Link this entry to a company, contact or engagement and its notes show there too.'
          }
        />
      </div>
      <div className="mt-6">
        <ActivityPanel entityType="diary_entry" entityId={id} />
      </div>
    </>
  );
}
