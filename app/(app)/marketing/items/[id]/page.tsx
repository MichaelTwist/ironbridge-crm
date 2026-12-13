import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActivityPanel } from '@/components/RecordPanels';
import { Badge, dangerButton, Facts, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { isLate } from '@/lib/marketing-plan';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { CampaignsNav } from '../../../campaigns/CampaignsNav';
import { deleteItem } from '../../actions';
import { ItemForm } from '../../ItemForm';

type Props = { params: Promise<{ id: string }> };

export default async function ItemPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/marketing/items/${id}`);
  const supabase = await supabaseServer();
  const item = must(
    await supabase
      .from('marketing_item')
      .select(
        '*, plan:marketing_plan!marketing_item_tenant_id_plan_id_fkey(id, name), owner:app_user!marketing_item_tenant_id_owner_id_fkey(display_name), campaign:campaign!marketing_item_tenant_id_campaign_id_fkey(id, name, status)',
      )
      .eq('id', id)
      .maybeSingle(),
    'activity',
  );
  if (!item || !item.plan) notFound();
  const deps = item.depends_on.length
    ? must(
        await supabase
          .from('marketing_item')
          .select('id, ref, title, status')
          .eq('plan_id', item.plan.id)
          .in('ref', item.depends_on),
        'dependencies',
      )
    : [];
  const today = londonDate(new Date().toISOString());

  return (
    <>
      <CampaignsNav current="plan" />
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href={`/marketing/plans/${item.plan.id}`}>
          {item.plan.name}
        </Link>
      </nav>
      <PageHeader
        title={`${item.ref} ${item.title}`}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={item.status}>{label(item.status)}</Badge>
            {isLate(item, today) && <Badge tone="red">Late</Badge>}
            {item.workstream}
          </span>
        }
        actions={
          session.canWrite && (
            <form action={deleteItem}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="plan_id" value={item.plan.id} />
              <button type="submit" className={dangerButton}>
                Delete
              </button>
            </form>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {session.canWrite ? (
            <Panel>
              <ItemForm planId={item.plan.id} item={item} />
            </Panel>
          ) : (
            <Panel>
              <Facts
                items={[
                  ['Type', label(item.kind)],
                  ['Channel', label(item.channel)],
                  ['Start', item.start_on && formatPlainDate(item.start_on)],
                  ['Due', item.due_on && formatPlainDate(item.due_on)],
                  ['Owner', item.owner?.display_name ?? item.owner_name],
                  ['Notes', item.notes],
                ]}
              />
            </Panel>
          )}
        </div>
        <div className="space-y-6">
          {item.campaign && (
            <Panel title="Campaign">
              <Link className={linkClass} href={`/campaigns/${item.campaign.id}`}>
                {item.campaign.name}
              </Link>{' '}
              <Badge tone={item.campaign.status}>{label(item.campaign.status)}</Badge>
            </Panel>
          )}
          {item.link_url && (
            <Panel title="Link">
              <a
                className={`${linkClass} break-all`}
                href={item.link_url}
                rel="noopener noreferrer"
                target="_blank"
              >
                {item.link_url}
              </a>
            </Panel>
          )}
          {item.depends_on.length > 0 && (
            <Panel title="Starts after">
              <ul className="space-y-1.5 text-sm">
                {item.depends_on.map((ref) => {
                  const d = deps.find((x) => x.ref === ref);
                  return (
                    <li key={ref}>
                      {d ? (
                        <>
                          <Link className={linkClass} href={`/marketing/items/${d.id}`}>
                            {d.ref} {d.title}
                          </Link>{' '}
                          <Badge tone={d.status}>{label(d.status)}</Badge>
                        </>
                      ) : (
                        <span className="text-muted">{ref} (not in this plan)</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          <ActivityPanel entityType="marketing_item" entityId={id} />
        </div>
      </div>
    </>
  );
}
