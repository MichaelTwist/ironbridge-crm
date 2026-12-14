import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmailPanel } from '@/components/EmailPanel';
import { ActivityPanel, DiaryPanel, NotesPanel } from '@/components/RecordPanels';
import {
  Badge,
  ButtonLink,
  Empty,
  Facts,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { setContactArchived } from '../actions';

type Props = { params: Promise<{ id: string }> };

export default async function ContactPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/contacts/${id}`);
  const supabase = await supabaseServer();
  const c = must(
    await supabase
      .from('contact')
      .select('*, organisation:organisation!contact_tenant_id_organisation_id_fkey(id, name)')
      .eq('id', id)
      .maybeSingle(),
    'contact',
  );
  if (!c) notFound();
  const links = must(
    await supabase
      .from('engagement_contact')
      .select(
        'id, role, engagement:engagement!engagement_contact_tenant_id_engagement_id_fkey(id, ref, title, status)',
      )
      .eq('contact_id', id),
    'engagements',
  );

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/contacts">
          Contacts
        </Link>
      </nav>
      <PageHeader
        title={`${c.first_name} ${c.last_name}`}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            {c.job_title}
            {c.organisation && (
              <>
                {c.job_title ? ' at ' : ''}
                <Link className={linkClass} href={`/organisations/${c.organisation.id}`}>
                  {c.organisation.name}
                </Link>
              </>
            )}
            {c.do_not_contact && <Badge tone="do_not_contact">Do not contact</Badge>}
            {c.email_opt_out_at && <Badge tone="do_not_contact">Unsubscribed</Badge>}
            {c.archived_at && <Badge tone="on_hold">Archived</Badge>}
          </span>
        }
        actions={
          session.canWrite && (
            <>
              <ButtonLink href={`/contacts/${id}/edit`} quiet>
                Edit
              </ButtonLink>
              <form action={setContactArchived}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="archive" value={c.archived_at ? 'false' : 'true'} />
                <button type="submit" className={quietButton}>
                  {c.archived_at ? 'Restore' : 'Archive'}
                </button>
              </form>
            </>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel>
            <Facts
              items={[
                [
                  'Email',
                  c.email && (
                    <a className={linkClass} href={`mailto:${c.email}`}>
                      {c.email}
                    </a>
                  ),
                ],
                [
                  'Phone',
                  c.phone && (
                    <a className={linkClass} href={`tel:${c.phone}`}>
                      {c.phone}
                    </a>
                  ),
                ],
                [
                  'Mobile',
                  c.mobile && (
                    <a className={linkClass} href={`tel:${c.mobile}`}>
                      {c.mobile}
                    </a>
                  ),
                ],
                [
                  'LinkedIn',
                  c.linkedin_url && (
                    <a
                      className={linkClass}
                      href={c.linkedin_url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Profile
                    </a>
                  ),
                ],
                ['How we met', c.source],
                ['Why we hold their details', label(c.lawful_basis)],
                ['Basis note', c.consent_note],
              ]}
            />
          </Panel>
          <Panel title="Engagements">
            {links.length === 0 ? (
              <Empty>Not linked to any engagement yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {links.map(
                  (l) =>
                    l.engagement && (
                      <li
                        key={l.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <Link className={linkClass} href={`/engagements/${l.engagement.id}`}>
                          {l.engagement.ref} {l.engagement.title}
                        </Link>
                        <span className="flex items-center gap-2 text-sm text-muted">
                          {l.role}
                          <Badge tone={l.engagement.status}>{label(l.engagement.status)}</Badge>
                        </span>
                      </li>
                    ),
                )}
              </ul>
            )}
          </Panel>
          <NotesPanel target="contact" recordId={id} canWrite={session.canWrite} />
          <EmailPanel
            contactId={id}
            optOutAt={c.email_opt_out_at}
            bouncedAt={c.email_bounced_at}
            canWrite={session.canWrite}
            isAdmin={session.role === 'admin'}
          />
        </div>
        <div className="space-y-6">
          <DiaryPanel target="contact" recordId={id} canWrite={session.canWrite} />
          <ActivityPanel entityType="contact" entityId={id} />
        </div>
      </div>
    </>
  );
}
