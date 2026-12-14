import Link from 'next/link';
import { fieldClass, linkClass, PageHeader, Panel, quietButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { profitAndLoss, type PnlRow } from '@/lib/books';
import { loadBillLines, loadBooksSetting, loadExpenses, loadInvoiceLines } from '@/lib/data/books';
import { loadFramework } from '@/lib/data/framework';
import { loadAllClientIngots } from '@/lib/data/ingots';
import { ingotPeriod, monthRange, monthsBetween, sumPeriods } from '@/lib/ingots';
import { londonDate } from '@/lib/time';

type Props = { searchParams: Promise<{ from?: string; to?: string }> };

export const metadata = { title: 'Profit and loss · IronBridge HQ' };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const money = (v: number) =>
  v === 0
    ? '–'
    : v < 0
      ? `(${Math.abs(v).toLocaleString('en-GB', { maximumFractionDigits: 0 })})`
      : v.toLocaleString('en-GB', { maximumFractionDigits: 0 });
const short = (m: string) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });

function Line({ r, strong }: { r: PnlRow; strong?: boolean }) {
  return (
    <tr className={strong ? 'border-t border-line font-semibold' : ''}>
      <th
        scope="row"
        className={`sticky left-0 bg-surface py-1.5 pr-4 text-left ${strong ? 'font-semibold' : 'font-normal'}`}
      >
        {r.label}
      </th>
      {r.values.map((v, i) => (
        <td key={i} className={`px-2 py-1.5 text-right tabular-nums ${v < 0 ? 'text-iron' : ''}`}>
          {money(v)}
        </td>
      ))}
      <td
        className={`py-1.5 pl-3 text-right font-semibold tabular-nums ${r.total < 0 ? 'text-iron' : ''}`}
      >
        {money(r.total)}
      </td>
    </tr>
  );
}

export default async function ProfitAndLossPage({ searchParams }: Props) {
  await requireSession('/books/profit-and-loss');
  const params = await searchParams;
  const today = londonDate(new Date().toISOString());
  const thisMonth = today.slice(0, 7);
  const to = params.to && MONTH.test(params.to) ? params.to : thisMonth;
  const defaultFrom = monthsBetween(`${Number(to.slice(0, 4)) - 1}-${to.slice(5)}`, to)[1]!;
  const fromRaw =
    params.from && MONTH.test(params.from) && params.from <= to ? params.from : defaultFrom;
  const months = monthsBetween(fromRaw, to).slice(-24);
  const from = months[0]!;
  const [start] = monthRange(from);
  const [, end] = monthRange(to);

  const [{ credits: c }, settings, lines, expenses, billLines] = await Promise.all([
    loadFramework(),
    loadBooksSetting(),
    loadInvoiceLines(start, end),
    loadExpenses({ from: start }),
    loadBillLines(start, end),
  ]);
  const clients = await loadAllClientIngots(c);
  const released = new Map<string, number>();
  for (const m of months) {
    const [a, b] = monthRange(m);
    released.set(
      m,
      sumPeriods(
        clients.map((cl) => ingotPeriod(cl.ledger, cl.usage, a, b, Number(c.credit_value_gbp))),
      ).released,
    );
  }
  const pnl = profitAndLoss({
    months,
    invoiceLines: lines,
    ingotReleased: released,
    expenses: expenses
      .filter((e) => e.spent_on <= end)
      .map((e) => ({
        spent_on: e.spent_on,
        net: e.net,
        vat: e.vat,
        category: e.category?.name ?? 'Other',
        pl_group: e.category?.pl_group ?? 'other',
      }))
      .concat(billLines),
    vatRegistered: settings.vat_registered,
  });
  const cols = months.length + 2;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/books">
          Books
        </Link>
      </nav>
      <PageHeader title="Profit and loss" eyebrow="Management view, in pounds" />
      <p className="mb-4 max-w-3xl text-sm text-muted">
        Work is counted when invoiced, and {c.credit_name} when the work is done (or they expire),
        not when the pack is sold. Payroll, pension, depreciation and corporation tax are only in
        QuickBooks, so they are not here. QuickBooks and your accountant hold the official figures.
      </p>
      <form className="mb-4 flex flex-wrap items-end gap-3" action="/books/profit-and-loss">
        <div>
          <label htmlFor="from" className="text-sm font-medium">
            From
          </label>
          <input id="from" name="from" type="month" defaultValue={from} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="to" className="text-sm font-medium">
            To
          </label>
          <input id="to" name="to" type="month" defaultValue={to} className={fieldClass} />
        </div>
        <button type="submit" className={quietButton}>
          Show
        </button>
      </form>
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted uppercase">
              <tr>
                <th className="sticky left-0 bg-surface py-2 pr-4 text-left">£</th>
                {months.map((m) => (
                  <th key={m} className="px-2 py-2 text-right whitespace-nowrap">
                    {short(m)}
                  </th>
                ))}
                <th className="py-2 pl-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th colSpan={cols} className="pt-3 pb-1 text-left font-display font-semibold">
                  Income
                </th>
              </tr>
              {pnl.income.map((r) => (
                <Line key={r.label} r={r} />
              ))}
              <Line r={pnl.incomeTotal} strong />
              <tr>
                <th colSpan={cols} className="pt-5 pb-1 text-left font-display font-semibold">
                  Costs
                </th>
              </tr>
              {pnl.costGroups.length === 0 && (
                <tr>
                  <td colSpan={cols} className="py-2 text-muted">
                    No expenses in this period.
                  </td>
                </tr>
              )}
              {pnl.costGroups.map((g) => [
                <tr key={`${g.label}-h`}>
                  <th
                    colSpan={cols}
                    className="pt-2 text-left text-xs font-medium text-muted uppercase"
                  >
                    {g.label}
                  </th>
                </tr>,
                ...g.rows.map((r) => <Line key={`${g.label}-${r.label}`} r={r} />),
                g.rows.length > 1 ? <Line key={`${g.label}-t`} r={g.subtotal} /> : null,
              ])}
              <Line r={pnl.costTotal} strong />
              <tr>
                <td colSpan={cols} className="py-2" />
              </tr>
              <Line r={pnl.profit} strong />
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          Figures are rounded to the pound; brackets are losses. Costs are expenses by the day spent
          and approved supplier bills by bill date, so don't also record a bill as an expense. They
          are{' '}
          {settings.vat_registered ? 'before VAT' : 'the full amount paid, as VAT is not reclaimed'}
          .
        </p>
      </Panel>
    </>
  );
}
