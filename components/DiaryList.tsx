import Link from 'next/link';
import { Badge, Empty, linkClass } from '@/components/ui';
import { label } from '@/lib/schemas';
import { formatDate, formatTime, londonDate } from '@/lib/time';
import { setDiaryDone } from '@/app/(app)/diary/actions';

export type DiaryRow = {
  id: string;
  kind: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  done_at: string | null;
  location: string | null;
  organisation: { id: string; name: string } | null;
  engagement: { id: string; ref: string } | null;
};

export const DIARY_SELECT =
  'id, kind, title, starts_at, ends_at, all_day, done_at, location, organisation:organisation!diary_entry_tenant_id_organisation_id_fkey(id, name), engagement:engagement!diary_entry_tenant_id_engagement_id_fkey(id, ref)';

/** Entries grouped by London day, in time order. */
export function DiaryList({
  rows,
  canWrite,
  days,
  empty,
}: {
  rows: DiaryRow[];
  canWrite: boolean;
  days?: string[];
  empty?: string;
}) {
  const byDay = new Map<string, DiaryRow[]>();
  for (const d of days ?? []) byDay.set(d, []);
  for (const r of rows) {
    const d = londonDate(r.starts_at);
    byDay.set(d, [...(byDay.get(d) ?? []), r]);
  }
  if (rows.length === 0 && !days) return <Empty>{empty ?? 'Nothing in the diary.'}</Empty>;
  return (
    <div className="space-y-5">
      {[...byDay.entries()].map(([day, items]) => (
        <section key={day}>
          <h3 className="mb-2 flex items-center justify-between text-sm font-semibold text-muted">
            {formatDate(`${day}T12:00:00Z`)}
            {canWrite && (
              <Link className={`${linkClass} text-xs font-medium`} href={`/diary/new?date=${day}`}>
                Add
              </Link>
            )}
          </h3>
          {items.length === 0 ? (
            <p className="rounded-tile border border-dashed border-line px-3 py-2 text-sm text-muted">
              Free
            </p>
          ) : (
            <ul className="space-y-2">
              {items.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center gap-3 rounded-tile border border-line bg-surface px-3 py-2"
                >
                  <span className="w-24 shrink-0 text-sm text-muted tabular-nums">
                    {r.all_day
                      ? 'All day'
                      : `${formatTime(r.starts_at)}${r.ends_at && londonDate(r.ends_at) === day ? `–${formatTime(r.ends_at)}` : ''}`}
                  </span>
                  <Badge tone={r.kind}>{label(r.kind)}</Badge>
                  <Link
                    className={`${linkClass} font-medium ${r.done_at ? 'line-through' : ''}`}
                    href={`/diary/${r.id}`}
                  >
                    {r.title}
                  </Link>
                  <span className="text-sm text-muted">
                    {r.organisation && (
                      <Link className={linkClass} href={`/organisations/${r.organisation.id}`}>
                        {r.organisation.name}
                      </Link>
                    )}
                    {r.engagement && (
                      <>
                        {' '}
                        ·{' '}
                        <Link className={linkClass} href={`/engagements/${r.engagement.id}`}>
                          {r.engagement.ref}
                        </Link>
                      </>
                    )}
                  </span>
                  {canWrite && (r.kind === 'task' || r.kind === 'deadline') && (
                    <form action={setDiaryDone} className="ml-auto">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="done" value={r.done_at ? 'false' : 'true'} />
                      <button
                        type="submit"
                        className="min-h-9 rounded-full border border-line px-3 text-xs font-medium hover:border-muted"
                      >
                        {r.done_at ? 'Undo' : 'Done'}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
