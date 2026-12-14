import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, SubmitButton, TextInput } from '@/components/ActionForm';
import { Badge, ButtonLink, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { dealFormOptions, loadDeals } from '@/lib/data/pipeline';
import { formatGbp } from '@/lib/money';
import { chance, STAGE_NAMES, weighted } from '@/lib/pipeline';
import { formatPlainDate } from '@/lib/time';
import { loseDeal, reopenDeal, winDeal } from '../actions';
import { DealForm } from '../DealForm';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; problem?: string }>;
};

export const metadata = { title: 'Deal · IronBridge HQ' };

const PROBLEMS: Record<string, string> = {
  engagement: "The engagement couldn't be started. Check you can edit Delivery, then try again.",
  won: "The deal couldn't be marked won. Try again.",
};

export default async function DealPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { saved, problem } = await searchParams;
  const session = await requireSession(`/pipeline/${id}`);
  const canWrite = session.modules.crm === 'edit' || session.modules.crm === 'manage';
  const [deal] = await loadDeals({ id });
  if (!deal) notFound();
  const open = deal.stage !== 'won' && deal.stage !== 'lost';
  const options = open && canWrite ? await dealFormOptions() : null;
  const quoteHref = `/books/new?kind=quote&organisation_id=${deal.organisation_id}${
    deal.contact_id ? `&contact_id=${deal.contact_id}` : ''
  }${deal.engagement_id ? `&engagement_id=${deal.engagement_id}` : ''}`;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/pipeline">
          Pipeline
        </Link>
      </nav>
      <PageHeader
        title={deal.title}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <Link className={linkClass} href={`/organisations/${deal.organisation_id}`}>
              {deal.organisation?.name}
            </Link>
            <Badge
              tone={deal.stage === 'won' ? 'active' : deal.stage === 'lost' ? 'closed' : 'other'}
            >
              {STAGE_NAMES[deal.stage]}
            </Badge>
          </span>
        }
        actions={
          canWrite && (
            <>
              {open && <ButtonLink href={quoteHref}>New quote</ButtonLink>}
              {open && (
                <form action={winDeal}>
                  <input type="hidden" name="id" value={deal.id} />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full bg-network px-4 text-sm font-semibold text-on-accent hover:bg-network-bright"
                  >
                    Won: start the engagement
                  </button>
                </form>
              )}
              {!open && (
                <form action={reopenDeal}>
                  <input type="hidden" name="id" value={deal.id} />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold hover:bg-paper"
                  >
                    Reopen
                  </button>
                </form>
              )}
            </>
          )
        }
      />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Saved.
        </p>
      )}
      {problem && PROBLEMS[problem] && (
        <p role="alert" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {PROBLEMS[problem]}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {options ? (
            <Panel title="Details">
              <DealForm deal={deal} {...options} />
            </Panel>
          ) : (
            <Panel title="Details">
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <dt className="text-muted">Value</dt>
                <dd>{formatGbp(deal.value_gbp)}</dd>
                <dt className="text-muted">Closed</dt>
                <dd>{deal.closed_on ? formatPlainDate(deal.closed_on) : 'Not yet'}</dd>
                {deal.lost_reason && (
                  <>
                    <dt className="text-muted">Why we lost it</dt>
                    <dd>{deal.lost_reason}</dd>
                  </>
                )}
                {deal.notes && (
                  <>
                    <dt className="text-muted">Notes</dt>
                    <dd className="whitespace-pre-line">{deal.notes}</dd>
                  </>
                )}
              </dl>
            </Panel>
          )}
          {open && canWrite && (
            <Panel title="Lost it?">
              <ActionForm action={loseDeal} className="max-w-xl space-y-3">
                <input type="hidden" name="id" value={deal.id} />
                <TextInput
                  name="lost_reason"
                  label="Why"
                  required
                  hint="e.g. went with another supplier, no budget this year. It helps spot patterns."
                />
                <SubmitButton>Mark as lost</SubmitButton>
              </ActionForm>
            </Panel>
          )}
        </div>
        <Panel title="At a glance">
          <dl className="grid gap-2 text-sm">
            <dt className="text-muted">Value</dt>
            <dd>{formatGbp(deal.value_gbp)}</dd>
            <dt className="text-muted">Chance of winning</dt>
            <dd>
              {chance(deal)}% · weighted {formatGbp(weighted(deal))}
            </dd>
            {deal.contact && (
              <>
                <dt className="text-muted">Main contact</dt>
                <dd>
                  <Link className={linkClass} href={`/contacts/${deal.contact.id}`}>
                    {deal.contact.first_name} {deal.contact.last_name}
                  </Link>
                </dd>
              </>
            )}
            {deal.owner && (
              <>
                <dt className="text-muted">Owner</dt>
                <dd>{deal.owner.display_name}</dd>
              </>
            )}
            {deal.expected_close && (
              <>
                <dt className="text-muted">Expected decision</dt>
                <dd>{formatPlainDate(deal.expected_close)}</dd>
              </>
            )}
            {deal.engagement && (
              <>
                <dt className="text-muted">Engagement</dt>
                <dd>
                  <Link className={linkClass} href={`/engagements/${deal.engagement.id}`}>
                    {deal.engagement.ref} {deal.engagement.title}
                  </Link>
                </dd>
              </>
            )}
            {deal.enquiry_id && (
              <>
                <dt className="text-muted">Came from</dt>
                <dd>
                  <Link className={linkClass} href={`/enquiries/${deal.enquiry_id}`}>
                    Website enquiry
                  </Link>
                </dd>
              </>
            )}
            <dt className="text-muted">Quotes and invoices</dt>
            <dd>
              <Link className={linkClass} href={`/organisations/${deal.organisation_id}/money`}>
                {deal.organisation?.name}&apos;s Money tab
              </Link>
            </dd>
          </dl>
        </Panel>
      </div>
    </>
  );
}
