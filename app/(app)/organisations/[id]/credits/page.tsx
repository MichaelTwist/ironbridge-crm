import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { CreditChart } from '@/components/CreditChart';
import { Badge, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadClientCredits } from '@/lib/data/credits';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { addCreditEntry, saveClientCreditUnit } from './actions';
import { ClientTabs } from '@/components/RecordTabs';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
};

export const metadata = { title: 'Credits · IronBridge HQ' };

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB');

export default async function OrganisationCreditsPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { saved } = await searchParams;
  const session = await requireSession(`/organisations/${id}/credits`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('id, name').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  const { credits: c } = await loadFramework();
  const data = await loadClientCredits(id, c);
  const b = data.balance;
  const unit = c.credit_name;
  const today = londonDate(new Date().toISOString());
  const lowLine = b.bought > 0 ? (b.bought * c.low_balance_percent) / 100 : undefined;
  const isAdmin = session.role === 'admin';
  // Carry the line on to today so a single day's movements still draw.
  const lastPoint = b.history.at(-1);
  const chartData =
    lastPoint && lastPoint.date < today
      ? [...b.history, { date: today, balance: lastPoint.balance }]
      : b.history;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/organisations">
          Companies
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/organisations/${id}`}>
          {org.name}
        </Link>
      </nav>
      <PageHeader title={`${unit}: ${org.name}`} eyebrow="Prepaid credit" />
      <ClientTabs id={id} current="credits" />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          {saved === 'purchase'
            ? 'Purchase recorded.'
            : saved === 'unit'
              ? 'Charging unit saved.'
              : 'Correction recorded.'}
        </p>
      )}
      {(b.low || b.overdrawn > 0) && (
        <p role="alert" className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {b.overdrawn > 0
            ? `${n1(b.overdrawn)} ${unit} of work has been done on account, beyond what was bought. Time to top up.`
            : `The balance is at or under ${c.low_balance_percent}% of what was bought. Time to talk about a top-up.`}
        </p>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            [
              'Available',
              `${n1(b.available)} ${unit}`,
              gbp.format(b.available * c.credit_value_gbp),
            ],
            ['Bought', `${n1(b.bought)} ${unit}`, null],
            ['Used', `${n1(b.used)} ${unit}`, null],
            ['Expired', `${n1(b.expired)} ${unit}`, null],
          ] as const
        ).map(([k, v, sub]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-xl font-semibold">{v}</p>
            {sub && <p className="text-sm text-muted">worth {sub}</p>}
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Balance over time">
          {chartData.length < 2 ? (
            <Empty>The chart appears once there is some history.</Empty>
          ) : (
            <>
              <CreditChart history={chartData} unit={unit} low={lowLine} />
              {lowLine !== undefined && (
                <p className="mt-2 text-xs text-muted">
                  Dashed line: the low-balance warning ({c.low_balance_percent}% of what was
                  bought).
                </p>
              )}
            </>
          )}
        </Panel>
        <Panel title="Engagements">
          {data.engagements.length === 0 ? (
            <Empty>No engagements yet.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted uppercase">
                <tr>
                  <th className="py-2 pr-2">Engagement</th>
                  <th className="py-2 pr-2">Basis</th>
                  <th className="py-2 pr-2 text-right">Allocated</th>
                  <th className="py-2 text-right">Drawn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.engagements.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 pr-2">
                      <Link className={linkClass} href={`/engagements/${e.id}`}>
                        {e.ref}
                      </Link>{' '}
                      {e.title}
                    </td>
                    <td className="py-2 pr-2">{label(e.mode)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{n1(e.allocated)}</td>
                    <td className="py-2 text-right tabular-nums">{n1(e.drawn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>

      {b.lots.length > 0 && (
        <div className="mb-6">
          <Panel title="Credit still to use, by purchase">
            <ul className="divide-y divide-line text-sm">
              {b.lots.map((l) => (
                <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    Bought {formatPlainDate(l.date)}: {n1(l.remaining)} of {n1(l.credits)} left
                  </span>
                  <span className={l.expires && l.expires <= today ? 'text-iron' : 'text-muted'}>
                    {l.expires ? `Expires ${formatPlainDate(l.expires)}` : 'Does not expire'}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      <div className="mb-6">
        <Panel title="Statement">
          {b.history.length === 0 ? (
            <Empty>Nothing bought or used yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="text-left text-xs text-muted uppercase">
                  <tr>
                    <th className="py-2 pr-2">Date</th>
                    <th className="py-2 pr-2">What</th>
                    <th className="py-2 pr-2 text-right">Change</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {b.history.map((h, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-2 whitespace-nowrap">{formatPlainDate(h.date)}</td>
                      <td className="py-2 pr-2">{h.label}</td>
                      <td
                        className={`py-2 pr-2 text-right tabular-nums ${h.change < 0 ? 'text-iron' : ''}`}
                      >
                        {h.change > 0 ? '+' : ''}
                        {n1(h.change)}
                      </td>
                      <td className="py-2 text-right tabular-nums">{n1(h.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="mb-6">
        <Panel title="Charging unit">
          <p className="mb-4 max-w-2xl text-sm text-muted">
            Each time entry and each task is charged in whole units of {n1(data.unit)}{' '}
            {unit.toLowerCase()}, rounded up, so the least charge is {n1(data.unit)}.{' '}
            {data.ownUnit
              ? 'This is set for this client only.'
              : `This is the default for every client (Settings, Framework).`}
          </p>
          {isAdmin && (
            <ActionForm
              action={saveClientCreditUnit}
              className="flex max-w-2xl flex-wrap items-end gap-4"
            >
              <input type="hidden" name="organisation_id" value={id} />
              <TextInput
                name="credit_unit"
                label="This client's unit"
                defaultValue={data.ownUnit ? String(data.unit) : ''}
                hint={`Blank uses the default (${n1(c.default_credit_unit)}). 0.5 charges by the half.`}
              />
              <SubmitButton>Save unit</SubmitButton>
            </ActionForm>
          )}
        </Panel>
      </div>

      {isAdmin ? (
        <Panel title={`Add ${unit.toLowerCase()} or correct the balance`}>
          <p className="mb-4 text-sm text-muted">
            Purchases expire {c.credit_expiry_months} months after the date bought. One{' '}
            {unit.toLowerCase().replace(/s$/, '')} is worth {gbp.format(c.credit_value_gbp)}.
            Entries can't be edited or deleted: add a correction instead, so the history stays
            honest.
          </p>
          <ActionForm action={addCreditEntry} className="max-w-2xl space-y-4">
            <input type="hidden" name="organisation_id" value={id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                name="kind"
                label="Type"
                required
                defaultValue="purchase"
                options={[
                  { value: 'purchase', label: 'Purchase' },
                  { value: 'adjustment', label: 'Correction (+ or -)' },
                ]}
              />
              <TextInput
                name="occurred_on"
                label="Date"
                type="date"
                defaultValue={today}
                required
              />
              <TextInput
                name="credits"
                label={unit}
                hint="e.g. 15, or -2 to take some off"
                required
              />
              <TextInput
                name="amount_gbp"
                label="Amount paid (£)"
                hint="Leave blank for corrections"
              />
            </div>
            <TextInput name="note" label="Note" hint="e.g. invoice number" />
            <SubmitButton>Record</SubmitButton>
          </ActionForm>
        </Panel>
      ) : (
        <p className="text-sm text-muted">
          <Badge tone="other">Admins only</Badge> An admin records purchases and corrections.
        </p>
      )}
    </>
  );
}
