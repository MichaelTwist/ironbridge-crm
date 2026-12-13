import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, SubmitButton } from '@/components/ActionForm';
import {
  Badge,
  ButtonLink,
  Empty,
  fieldClass,
  linkClass,
  PageHeader,
  Panel,
  quietButton,
} from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { ilikeTerm, isUuid, must } from '@/lib/data/db';
import { label, ORGANISATION_KINDS } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { addListMembers, removeListMember, setListArchived } from '../../actions';
import { CampaignsNav } from '../../CampaignsNav';
import { SelectAll } from './SelectAll';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type Status = {
  email: string | null;
  do_not_contact: boolean;
  email_opt_out_at: string | null;
  email_bounced_at: string | null;
  archived_at: string | null;
};
/** Why a contact on the list won't be emailed (consent is checked per campaign). */
function why(c: Status): string | null {
  if (!c.email) return 'no_email';
  if (c.archived_at) return 'archived';
  if (c.do_not_contact) return 'do_not_contact';
  if (c.email_opt_out_at) return 'unsubscribed';
  if (c.email_bounced_at) return 'bounced';
  return null;
}

const CONTACT_COLUMNS =
  'id, first_name, last_name, email, lawful_basis, do_not_contact, email_opt_out_at, email_bounced_at, archived_at';

export default async function ListPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/campaigns/lists/${id}`);
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q : '';
  const kind =
    typeof sp.kind === 'string' && (ORGANISATION_KINDS as readonly string[]).includes(sp.kind)
      ? sp.kind
      : '';
  const added = typeof sp.added === 'string' ? sp.added : '';

  const supabase = await supabaseServer();
  const list = must(
    await supabase.from('mailing_list').select('*').eq('id', id).maybeSingle(),
    'list',
  );
  if (!list) notFound();
  const members = must(
    await supabase
      .from('mailing_list_member')
      .select(
        `id, contact:contact!mailing_list_member_tenant_id_contact_id_fkey(${CONTACT_COLUMNS}, organisation:organisation!contact_tenant_id_organisation_id_fkey(name))`,
      )
      .eq('list_id', id)
      .limit(5000),
    'members',
  ).sort((a, b) =>
    `${a.contact?.last_name} ${a.contact?.first_name}`.localeCompare(
      `${b.contact?.last_name} ${b.contact?.first_name}`,
    ),
  );
  const onList = new Set(members.map((m) => m.contact?.id));

  // Contacts to add: current, with an email address, matching the search and organisation type.
  let candidatesQuery = supabase
    .from('contact')
    .select(
      `${CONTACT_COLUMNS}, organisation:organisation!contact_tenant_id_organisation_id_fkey${kind ? '!inner' : ''}(name, kind)`,
    )
    .is('archived_at', null)
    .not('email', 'is', null)
    .order('last_name')
    .order('first_name')
    .limit(500);
  if (kind) candidatesQuery = candidatesQuery.eq('organisation.kind', kind);
  if (q) {
    const t = ilikeTerm(q);
    candidatesQuery = candidatesQuery.or(
      `first_name.ilike.${t},last_name.ilike.${t},email.ilike.${t},job_title.ilike.${t}`,
    );
  }
  const candidates = session.canWrite
    ? must(await candidatesQuery, 'contacts').filter((c) => !onList.has(c.id))
    : [];
  const reachable = members.filter((m) => m.contact && !why(m.contact)).length;

  return (
    <>
      <CampaignsNav current="lists" />
      <PageHeader
        title={list.name}
        eyebrow={list.description ?? 'Mailing list'}
        actions={
          session.canWrite && (
            <>
              <ButtonLink href={`/campaigns/new?list_id=${id}`}>
                New campaign to this list
              </ButtonLink>
              <ButtonLink href={`/campaigns/lists/${id}/edit`} quiet>
                Edit
              </ButtonLink>
              <form action={setListArchived}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="archive" value={list.archived_at ? 'false' : 'true'} />
                <button type="submit" className={quietButton}>
                  {list.archived_at ? 'Restore' : 'Archive'}
                </button>
              </form>
            </>
          )
        }
      />
      {added && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Added to the list.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={`On the list (${members.length})`}>
          <p className="mb-3 text-sm text-muted">
            {reachable} can be emailed today. Anyone marked below is left out when a campaign is
            sent.
          </p>
          {members.length === 0 ? (
            <Empty>No one on this list yet.</Empty>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {members.map(
                (m) =>
                  m.contact && (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        <Link className={linkClass} href={`/contacts/${m.contact.id}`}>
                          {m.contact.first_name} {m.contact.last_name}
                        </Link>
                        {m.contact.organisation && (
                          <span className="text-muted"> · {m.contact.organisation.name}</span>
                        )}
                        {why(m.contact) && (
                          <>
                            {' '}
                            <Badge tone="do_not_contact">{label(why(m.contact))}</Badge>
                          </>
                        )}
                      </span>
                      {session.canWrite && (
                        <form action={removeListMember}>
                          <input type="hidden" name="id" value={m.id} />
                          <input type="hidden" name="list_id" value={id} />
                          <button
                            type="submit"
                            className="min-h-9 text-muted underline underline-offset-4"
                          >
                            Remove
                          </button>
                        </form>
                      )}
                    </li>
                  ),
              )}
            </ul>
          )}
        </Panel>
        {session.canWrite && (
          <Panel title="Add contacts">
            <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
              <div className="min-w-40 flex-1">
                <label htmlFor="q" className="text-sm font-medium">
                  Search
                </label>
                <input id="q" name="q" defaultValue={q} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="kind" className="text-sm font-medium">
                  Organisation type
                </label>
                <select id="kind" name="kind" defaultValue={kind} className={fieldClass}>
                  <option value="">Any</option>
                  {ORGANISATION_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {label(k)}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className={quietButton}>
                Show
              </button>
            </form>
            {candidates.length === 0 ? (
              <Empty>No more contacts with an email address match.</Empty>
            ) : (
              <ActionForm action={addListMembers} className="space-y-3">
                <input type="hidden" name="list_id" value={id} />
                <SelectAll />
                <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto text-sm">
                  {candidates.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 py-1.5">
                      <input
                        id={`add-${c.id}`}
                        type="checkbox"
                        name="contact_id"
                        value={c.id}
                        className="size-5 accent-network"
                      />
                      <label htmlFor={`add-${c.id}`} className="flex-1">
                        {c.first_name} {c.last_name}
                        {c.organisation && (
                          <span className="text-muted"> · {c.organisation.name}</span>
                        )}
                        {why(c) && (
                          <>
                            {' '}
                            <Badge tone="do_not_contact">{label(why(c))}</Badge>
                          </>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
                <SubmitButton>Add ticked contacts</SubmitButton>
              </ActionForm>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
