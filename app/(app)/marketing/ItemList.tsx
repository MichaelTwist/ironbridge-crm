import Link from 'next/link';
import { Badge, linkClass } from '@/components/ui';
import { isLate } from '@/lib/marketing-plan';
import { label } from '@/lib/schemas';
import { formatPlainDate } from '@/lib/time';
import { StatusSelect } from './StatusSelect';

export type ListItem = {
  id: string;
  ref: string;
  title: string;
  workstream: string | null;
  kind: string;
  channel: string | null;
  status: string;
  start_on: string | null;
  due_on: string | null;
  owner_name: string | null;
  owner: { display_name: string } | null;
  campaign_id: string | null;
  plan?: { id: string; name: string } | null;
};

export const ITEM_SELECT =
  'id, ref, title, workstream, kind, channel, status, start_on, due_on, owner_name, campaign_id, owner:app_user!marketing_item_tenant_id_owner_id_fkey(display_name)';

const KIND_TONE: Record<string, string> = {
  milestone: 'deadline',
  build: 'prospect',
  campaign: 'client',
  event: 'amber',
};

/** A table of plan activities with a quick status change. */
export function ItemList({
  items,
  today,
  canWrite,
  back,
  showWorkstream = true,
}: {
  items: ListItem[];
  today: string;
  canWrite: boolean;
  back: string;
  showWorkstream?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="px-4 py-3">Activity</th>
            {showWorkstream && <th className="px-4 py-3">Workstream</th>}
            <th className="px-4 py-3">Dates</th>
            <th className="px-4 py-3">Owner</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => {
            const late = isLate(i, today);
            return (
              <tr key={i.id} id={`item-${i.id}`} className="border-b border-line last:border-0">
                <td className="px-4 py-3">
                  <span className="text-muted tabular-nums">{i.ref}</span>{' '}
                  <Link className={`${linkClass} font-medium`} href={`/marketing/items/${i.id}`}>
                    {i.title}
                  </Link>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone={KIND_TONE[i.kind] ?? i.kind}>{label(i.kind)}</Badge>
                    {i.channel && <Badge tone="other">{label(i.channel)}</Badge>}
                    {i.campaign_id && (
                      <Link className={`${linkClass} text-xs`} href={`/campaigns/${i.campaign_id}`}>
                        Campaign
                      </Link>
                    )}
                    {i.plan && <span className="text-xs text-muted">{i.plan.name}</span>}
                  </span>
                </td>
                {showWorkstream && <td className="px-4 py-3 text-muted">{i.workstream}</td>}
                <td
                  className={`px-4 py-3 whitespace-nowrap ${late ? 'font-semibold text-iron' : ''}`}
                >
                  {i.start_on && i.start_on !== i.due_on && (
                    <span className="block text-muted">from {formatPlainDate(i.start_on)}</span>
                  )}
                  {i.due_on ? `due ${formatPlainDate(i.due_on)}` : 'No date'}
                  {late && <span className="block text-xs">Late</span>}
                </td>
                <td className="px-4 py-3 text-muted">
                  {i.owner?.display_name ?? i.owner_name ?? ''}
                </td>
                <td className="px-4 py-3">
                  {canWrite ? (
                    <StatusSelect id={i.id} status={i.status} back={back} />
                  ) : (
                    <Badge tone={i.status}>{label(i.status)}</Badge>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A thin progress bar (SVG attributes, so the strict CSP holds). */
export function ProgressBar({ percent }: { percent: number }) {
  return (
    <svg
      viewBox="0 0 100 8"
      preserveAspectRatio="none"
      className="mt-3 block h-2 w-full overflow-hidden rounded-full"
      role="img"
      aria-label={`${percent}% done`}
    >
      <rect width={100} height={8} className="fill-paper" />
      <rect width={percent} height={8} className="fill-ok" />
    </svg>
  );
}
