import Link from 'next/link';
import { Badge, Empty, linkClass, PageHeader, primaryButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { ENQUIRY_STATUSES, label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { convertEnquiry, setEnquiryStatus } from './actions';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Enquiries · IronBridge CRM' };

export default async function EnquiriesPage({ searchParams }: Props) {
  const session = await requireSession('/enquiries');
  const p = await searchParams;
  const all = p.all === '1';
  const supabase = await supabaseServer();
  let query = supabase
    .from('enquiry')
    .select('*')
    .order('received_at', { ascending: false })
    .limit(200);
  if (!all) query = query.in('status', ['new', 'contacted']);
  const rows = must(await query, 'enquiries');

  return (
    <>
      <PageHeader title="Enquiries" eyebrow="From the website contact form" />
      {rows.length === 0 ? (
        <div className="rounded-panel border border-line bg-surface">
          <Empty>No open enquiries.</Empty>
        </div>
      ) : (
        <ul className="space-y-4">
          {rows.map((e) => (
            <li key={e.id} className="rounded-panel border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    <Link className={linkClass} href={`/enquiries/${e.id}`}>
                      {e.name}
                    </Link>
                    {e.company && <span className="font-normal text-muted"> · {e.company}</span>}
                  </p>
                  <p className="text-sm">
                    <a className={linkClass} href={`mailto:${e.email}`}>
                      {e.email}
                    </a>
                    {e.business_size && (
                      <span className="text-muted"> · {e.business_size} staff</span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted">
                  <Badge tone={e.status}>{label(e.status)}</Badge>
                  {formatDate(e.received_at)} {formatTime(e.received_at)}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap">{e.message}</p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {e.contact_id ? (
                  <Link className={linkClass} href={`/contacts/${e.contact_id}`}>
                    Open contact
                  </Link>
                ) : (
                  session.canWrite && (
                    <form action={convertEnquiry}>
                      <input type="hidden" name="id" value={e.id} />
                      <button type="submit" className={primaryButton}>
                        Add as contact
                      </button>
                    </form>
                  )
                )}
                {session.canWrite && (
                  <form action={setEnquiryStatus} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={e.id} />
                    <label htmlFor={`status-${e.id}`} className="text-sm">
                      Status
                    </label>
                    <select
                      id={`status-${e.id}`}
                      name="status"
                      defaultValue={e.status}
                      className="min-h-11 rounded-tile border border-line bg-surface px-2 text-sm"
                    >
                      {ENQUIRY_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="min-h-11 text-sm text-network underline underline-offset-4"
                    >
                      Update
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm">
        <Link className={linkClass} href={all ? '/enquiries' : '/enquiries?all=1'}>
          {all ? 'Show open enquiries only' : 'Show all enquiries'}
        </Link>
      </p>
    </>
  );
}
