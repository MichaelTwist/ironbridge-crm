import Link from 'next/link';
import { Empty, fieldClass, linkClass, PageHeader, Panel, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { loadFramework } from '@/lib/data/framework';
import { loadAllClientIngots } from '@/lib/data/ingots';
import { deferredAt, ingotPeriod, monthRange, sumPeriods } from '@/lib/ingots';
import { formatGbp } from '@/lib/money';
import { formatPlainDate, londonDate } from '@/lib/time';

type Props = { searchParams: Promise<{ asof?: string; month?: string }> };

export const metadata = { title: 'Ingots summary · IronBridge CRM' };

const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB');
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthName = (m: string) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export default async function IngotsSummaryPage({ searchParams }: Props) {
  await requireSession('/books/ingots');
  const params = await searchParams;
  const today = londonDate(new Date().toISOString());
  const asOf = params.asof && ISO.test(params.asof) ? params.asof : today;
  const month = params.month && MONTH.test(params.month) ? params.month : today.slice(0, 7);
  const { credits: c } = await loadFramework();
  const value = Number(c.credit_value_gbp);
  const unit = c.credit_name;
  const clients = await loadAllClientIngots(c);

  const rows = clients.map((cl) => {
    const d = deferredAt(cl.ledger, cl.usage, asOf, value);
    const bought = cl.ledger
      .filter((e) => e.credits > 0 && e.occurred_on <= asOf)
      .reduce((s, e) => s + e.credits, 0);
    const used = cl.usage.filter((u) => u.date <= asOf).reduce((s, u) => s + u.credits, 0);
    return { ...cl, ...d, bought, used };
  });
  const total = rows.reduce(
    (t, r) => ({
      bought: t.bought + r.bought,
      used: t.used + r.used,
      credits: t.credits + r.credits,
      value: Math.round((t.value + r.value) * 100) / 100,
      overdrawn: t.overdrawn + r.overdrawn,
    }),
    { bought: 0, used: 0, credits: 0, value: 0, overdrawn: 0 },
  );
  const [from, to] = monthRange(month);
  const period = sumPeriods(clients.map((cl) => ingotPeriod(cl.ledger, cl.usage, from, to, value)));

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/books">
          Books
        </Link>
      </nav>
      <PageHeader title={`${unit} summary`} eyebrow="Prepaid work still owed to clients" />
      <p className="mb-6 max-w-3xl text-sm text-muted">
        Money paid for {unit} is held as deferred income (account 2300) until the work is done or
        the {unit} expire. Each {unit.replace(/s$/, '')} is valued at what the client paid for it.
      </p>

      <form className="mb-4 flex flex-wrap items-end gap-3" action="/books/ingots">
        <div>
          <label htmlFor="asof" className="text-sm font-medium">
            Position at the end of
          </label>
          <input id="asof" name="asof" type="date" defaultValue={asOf} className={fieldClass} />
        </div>
        <input type="hidden" name="month" value={month} />
        <button type="submit" className={quietButton}>
          Show
        </button>
      </form>

      <div className="mb-6">
        <Panel title={`Outstanding at ${formatPlainDate(asOf)}`}>
          {rows.length === 0 ? (
            <Empty>No client has bought {unit} yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="text-left text-xs text-muted uppercase">
                  <tr>
                    <th className="py-2 pr-2">Client</th>
                    <th className="py-2 pr-2 text-right">Bought</th>
                    <th className="py-2 pr-2 text-right">Used</th>
                    <th className="py-2 pr-2 text-right">Outstanding</th>
                    <th className="py-2 pr-2 text-right">Deferred income</th>
                    <th className="py-2 text-right">Work beyond paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.organisationId}>
                      <td className="py-2 pr-2">
                        <Link
                          className={linkClass}
                          href={`/organisations/${r.organisationId}/credits`}
                        >
                          {r.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">{n1(r.bought)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{n1(r.used)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{n1(r.credits)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatGbp(r.value)}</td>
                      <td
                        className={`py-2 text-right tabular-nums ${r.overdrawn > 0 ? 'text-iron' : ''}`}
                      >
                        {r.overdrawn > 0 ? n1(r.overdrawn) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-line font-semibold">
                  <tr>
                    <td className="py-2 pr-2">Total</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{n1(total.bought)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{n1(total.used)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{n1(total.credits)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{formatGbp(total.value)}</td>
                    <td className="py-2 text-right tabular-nums">
                      {total.overdrawn > 0 ? n1(total.overdrawn) : ''}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            &quot;Work beyond paid&quot; is {unit} used with none left to cover them: time to
            invoice a top-up.
          </p>
        </Panel>
      </div>

      <Panel title={`Month-end journal: ${monthName(month)}`}>
        <form className="mb-4 flex flex-wrap items-end gap-3" action="/books/ingots">
          <input type="hidden" name="asof" value={asOf} />
          <div>
            <label htmlFor="month" className="text-sm font-medium">
              Month
            </label>
            <input
              id="month"
              name="month"
              type="month"
              defaultValue={month}
              className={fieldClass}
            />
          </div>
          <button type="submit" className={quietButton}>
            Show
          </button>
        </form>
        <dl className="grid max-w-xl grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
          <dt>Deferred income at the start</dt>
          <dd className="text-right tabular-nums">{formatGbp(period.openingValue)}</dd>
          <dt>
            Paid for {unit} in the month ({n1(period.boughtCredits)})
          </dt>
          <dd className="text-right tabular-nums">{formatGbp(period.paidIn)}</dd>
          <dt>Released: work delivered ({n1(period.usedCredits)} used) and expiries</dt>
          <dd className="text-right tabular-nums">−{formatGbp(period.released)}</dd>
          <dt className="border-t border-line pt-1 font-semibold">Deferred income at the end</dt>
          <dd className="border-t border-line pt-1 text-right font-semibold tabular-nums">
            {formatGbp(period.closingValue)}
          </dd>
        </dl>
        {period.released !== 0 && (
          <p className="mt-4 max-w-2xl rounded-tile bg-network-soft px-3 py-2 text-sm text-network">
            In QuickBooks, post one journal dated {formatPlainDate(to)}: debit 2300 Deferred income{' '}
            {formatGbp(period.released)}, credit 4010 Ingot work delivered (and 4020 Expired Ingots
            for any that expired) {formatGbp(period.released)}.
          </p>
        )}
      </Panel>
    </>
  );
}
