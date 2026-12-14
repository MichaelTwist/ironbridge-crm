import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActivityPanel } from '@/components/RecordPanels';
import { Badge, Facts, linkClass, PageHeader, Panel, primaryButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { ENQUIRY_STATUSES, label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { convertEnquiry, setEnquiryStatus } from '../actions';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Enquiry · IronBridge HQ' };

export default async function EnquiryPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/enquiries/${id}`);
  const supabase = await supabaseServer();
  const e = must(
    await supabase
      .from('enquiry')
      .select(
        '*, contact:contact!enquiry_tenant_id_contact_id_fkey(id, first_name, last_name, organisation:organisation!contact_tenant_id_organisation_id_fkey(id, name))',
      )
      .eq('id', id)
      .maybeSingle(),
    'enquiry',
  );
  if (!e) notFound();
  const contact = e.contact as unknown as {
    id: string;
    first_name: string;
    last_name: string;
    organisation: { id: string; name: string } | null;
  } | null;
  const alerts = [
    e.alerted_email_at && `email ${formatTime(e.alerted_email_at)}`,
    e.alerted_whatsapp_at && `WhatsApp ${formatTime(e.alerted_whatsapp_at)}`,
  ].filter(Boolean);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/enquiries">
          Enquiries
        </Link>
      </nav>
      <PageHeader
        title={e.company ? `${e.name} (${e.company})` : e.name}
        eyebrow={
          <span className="flex items-center gap-2">
            <Badge tone={e.status}>{label(e.status)}</Badge>
            {formatDate(e.received_at)} {formatTime(e.received_at)}
          </span>
        }
        actions={
          session.canWrite && (
            <>
              <form action={convertEnquiry}>
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="then" value="deal" />
                <button type="submit" className={primaryButton}>
                  {contact ? 'Add a deal' : 'Add as a deal'}
                </button>
              </form>
              {!contact && (
                <form action={convertEnquiry}>
                  <input type="hidden" name="id" value={e.id} />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold hover:bg-paper"
                  >
                    Contact only
                  </button>
                </form>
              )}
            </>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel title="Message">
            <p className="whitespace-pre-wrap">{e.message}</p>
          </Panel>
          <ActivityPanel entityType="enquiry" entityId={e.id} />
        </div>
        <div className="space-y-6">
          <Panel>
            <Facts
              items={[
                [
                  'Email',
                  <a key="email" className={linkClass} href={`mailto:${e.email}`}>
                    {e.email}
                  </a>,
                ],
                ['Business size', e.business_size && `${e.business_size} staff`],
                ['Source', e.source === 'website' ? 'Website form' : 'Added by hand'],
                ['Alerts sent', alerts.length ? alerts.join(', ') : 'None'],
              ]}
            />
            {session.canWrite && (
              <form action={setEnquiryStatus} className="mt-4 flex items-center gap-2">
                <input type="hidden" name="id" value={e.id} />
                <label htmlFor="status" className="text-sm">
                  Status
                </label>
                <select
                  id="status"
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
          </Panel>
          <Panel title="Related">
            {contact ? (
              <ul className="space-y-1">
                <li>
                  Contact:{' '}
                  <Link className={linkClass} href={`/contacts/${contact.id}`}>
                    {contact.first_name} {contact.last_name}
                  </Link>
                </li>
                {contact.organisation && (
                  <li>
                    Organisation:{' '}
                    <Link className={linkClass} href={`/organisations/${contact.organisation.id}`}>
                      {contact.organisation.name}
                    </Link>
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-sm text-muted">Not added as a contact yet.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
