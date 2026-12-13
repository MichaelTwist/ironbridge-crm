import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CreditSummary } from '@/components/CreditSummary';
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
import { loadClientCredits } from '@/lib/data/credits';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { setOrganisationArchived } from '../actions';

type Props = { params: Promise<{ id: string }> };

export default async function OrganisationPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/organisations/${id}`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('*').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  const [contacts, engagements] = await Promise.all([
    supabase
      .from('contact')
      .select('id, first_name, last_name, job_title, do_not_contact')
      .eq('organisation_id', id)
      .is('archived_at', null)
      .order('last_name'),
    supabase
      .from('engagement')
      .select('id, ref, title, status')
      .eq('organisation_id', id)
      .is('archived_at', null)
      .order('ref', { ascending: false }),
  ]);
  const framework = await loadFramework();
  const credits = await loadClientCredits(id, framework.credits);
  const people = must(contacts, 'contacts');
  const work = must(engagements, 'engagements');

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/organisations">
          Organisations
        </Link>
      </nav>
      <PageHeader
        title={org.name}
        eyebrow={
          <span className="flex gap-2">
            <Badge tone={org.kind}>{label(org.kind)}</Badge>
            {org.archived_at && <Badge tone="on_hold">Archived</Badge>}
          </span>
        }
        actions={
          session.canWrite && (
            <>
              <ButtonLink href={`/organisations/${id}/edit`} quiet>
                Edit
              </ButtonLink>
              <form action={setOrganisationArchived}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="archive" value={org.archived_at ? 'false' : 'true'} />
                <button type="submit" className={quietButton}>
                  {org.archived_at ? 'Restore' : 'Archive'}
                </button>
              </form>
            </>
          )
        }
      />
      <nav aria-label="Client workspace" className="mb-6 flex flex-wrap gap-2">
        {[
          ['Client summary', 'summary'],
          ['Discovery and Bridge Score', 'discovery'],
          ['Registers', 'registers'],
          [framework.credits.credit_name, 'credits'],
        ].map(([text, path]) => (
          <ButtonLink key={path} href={`/organisations/${id}/${path}`} quiet>
            {text}
          </ButtonLink>
        ))}
      </nav>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel>
            <Facts
              items={[
                [
                  'Website',
                  org.website && (
                    <a
                      className={linkClass}
                      href={org.website}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {org.website}
                    </a>
                  ),
                ],
                [
                  'Email',
                  org.email && (
                    <a className={linkClass} href={`mailto:${org.email}`}>
                      {org.email}
                    </a>
                  ),
                ],
                ['Phone', org.phone],
                ['Sector', org.sector],
                [
                  'Address',
                  org.address && (
                    <span className="whitespace-pre-wrap">
                      {org.address}
                      {org.postcode ? `\n${org.postcode}` : ''}
                    </span>
                  ),
                ],
                ['Companies House', org.company_number],
                [
                  'Client folder',
                  org.folder_url && (
                    <a
                      className={linkClass}
                      href={org.folder_url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Open folder
                    </a>
                  ),
                ],
              ]}
            />
            {!org.website &&
              !org.email &&
              !org.phone &&
              !org.sector &&
              !org.address &&
              !org.company_number &&
              !org.folder_url && <Empty>No details yet.</Empty>}
          </Panel>
          <Panel
            title="People"
            actions={
              session.canWrite && (
                <Link
                  className={`${linkClass} text-sm`}
                  href={`/contacts/new?organisation_id=${id}`}
                >
                  Add person
                </Link>
              )
            }
          >
            {people.length === 0 ? (
              <Empty>No contacts at this organisation yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {people.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link className={linkClass} href={`/contacts/${c.id}`}>
                      {c.first_name} {c.last_name}
                    </Link>
                    <span className="flex items-center gap-2 text-sm text-muted">
                      {c.job_title}
                      {c.do_not_contact && <Badge tone="do_not_contact">Do not contact</Badge>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel
            title="Engagements"
            actions={
              session.canWrite && (
                <Link
                  className={`${linkClass} text-sm`}
                  href={`/engagements/new?organisation_id=${id}`}
                >
                  New engagement
                </Link>
              )
            }
          >
            {work.length === 0 ? (
              <Empty>No engagements yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {work.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link className={linkClass} href={`/engagements/${e.id}`}>
                      {e.ref} {e.title}
                    </Link>
                    <Badge tone={e.status}>{label(e.status)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <NotesPanel target="organisation" recordId={id} canWrite={session.canWrite} />
        </div>
        <div className="space-y-6">
          <CreditSummary organisationId={id} credits={credits} settings={framework.credits} />
          <DiaryPanel target="organisation" recordId={id} canWrite={session.canWrite} />
          <ActivityPanel entityType="organisation" entityId={id} />
        </div>
      </div>
    </>
  );
}
