import Link from 'next/link';
import { Panel, linkClass } from '@/components/ui';
import type { ClientCredits } from '@/lib/data/credits';
import type { CreditSettings } from '@/lib/data/framework';

const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB');

/** A small credit panel for the organisation and engagement pages. */
export function CreditSummary({
  organisationId,
  credits,
  settings,
  engagementId,
}: {
  organisationId: string;
  credits: ClientCredits;
  settings: CreditSettings;
  engagementId?: string;
}) {
  const b = credits.balance;
  const unit = settings.credit_name;
  const e = engagementId ? credits.engagements.find((x) => x.id === engagementId) : undefined;
  const warn = b.overdrawn > 0 || (b.low && b.bought > 0);
  return (
    <Panel
      title={unit}
      actions={
        <Link className={`${linkClass} text-sm`} href={`/organisations/${organisationId}/credits`}>
          Statement
        </Link>
      }
    >
      <p className="font-display text-2xl font-semibold">
        {n1(b.available)} <span className="text-base font-medium text-muted">available</span>
      </p>
      {warn && (
        <p className="mt-1 text-sm font-medium text-iron">
          {b.overdrawn > 0 ? `${n1(b.overdrawn)} used on account` : 'Running low'}
        </p>
      )}
      <p className="mt-1 text-sm text-muted">
        {n1(b.bought)} bought · {n1(b.used)} used
        {b.expired > 0 ? ` · ${n1(b.expired)} expired` : ''}
      </p>
      {e && (
        <p className="mt-3 border-t border-line pt-3 text-sm">
          This engagement:{' '}
          {e.mode === 'fixed'
            ? `${n1(e.drawn)} of ${n1(e.allocated)} drawn`
            : `${n1(e.drawn)} drawn from time logged`}
        </p>
      )}
    </Panel>
  );
}
