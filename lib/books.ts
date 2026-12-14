/**
 * Books: VAT, invoice states, the money summary and the import files for the accounting system.
 * Pure functions (no database), so they are tested on their own. The database works out line
 * amounts the same way (sales_line.net and .vat), and lineAmounts() mirrors it for previews.
 */

/** Headings for running costs in the management P&L, in the chart of accounts' order. */
export const PL_GROUPS = [
  'direct',
  'staff',
  'premises',
  'travel',
  'it',
  'marketing',
  'professional',
  'office',
  'finance',
  'other',
] as const;
export type PlGroup = (typeof PL_GROUPS)[number];
export const PL_GROUP_LABEL: Record<PlGroup, string> = {
  direct: 'Direct costs',
  staff: 'Staff',
  premises: 'Premises',
  travel: 'Travel and subsistence',
  it: 'IT and communications',
  marketing: 'Sales and marketing',
  professional: 'Professional and compliance',
  office: 'Office',
  finance: 'Finance',
  other: 'Other',
};

export const VAT_CODES = ['standard', 'reduced', 'zero', 'exempt', 'none'] as const;
export type VatCode = (typeof VAT_CODES)[number];

export const VAT_RATE: Record<VatCode, number> = {
  standard: 0.2,
  reduced: 0.05,
  zero: 0,
  exempt: 0,
  none: 0,
};

export const VAT_LABEL: Record<VatCode, string> = {
  standard: '20% VAT',
  reduced: '5% VAT',
  zero: 'Zero rated',
  exempt: 'Exempt',
  none: 'No VAT',
};

/** Xero's standard UK tax rate names. They must match the organisation's tax rates exactly. */
const XERO_TAX: Record<VatCode, { income: string; expense: string }> = {
  standard: { income: '20% (VAT on Income)', expense: '20% (VAT on Expenses)' },
  reduced: { income: '5% (VAT on Income)', expense: '5% (VAT on Expenses)' },
  zero: { income: 'Zero Rated Income', expense: 'Zero Rated Expenses' },
  exempt: { income: 'Exempt Income', expense: 'Exempt Expenses' },
  none: { income: 'No VAT', expense: 'No VAT' },
};

/** QuickBooks Online UK VAT codes (matched to QuickBooks' own codes during the import). */
const QBO_TAX: Record<VatCode, string> = {
  standard: '20.0% S',
  reduced: '5.0% R',
  zero: '0.0% Z',
  exempt: 'Exempt',
  none: 'No VAT',
};

/** Pennies, so sums never drift (0.1 + 0.2). */
const pence = (pounds: number) => Math.round(pounds * 100);
const pounds = (p: number) => p / 100;

/** Rounds half away from zero to the penny, like Postgres round(numeric, 2). */
export function roundPounds(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * 100 + 1e-9)) / 100;
}

export function lineAmounts(quantity: number, unitPrice: number, vatCode: VatCode) {
  const net = roundPounds(quantity * unitPrice);
  const vat = roundPounds(net * VAT_RATE[vatCode]);
  return { net, vat, total: pounds(pence(net) + pence(vat)) };
}

export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'void';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined';
export type OrderStatus = 'draft' | 'confirmed' | 'completed' | 'cancelled';
export type PurchaseOrderStatus = 'draft' | 'sent' | 'received' | 'cancelled';
export type BillStatus = 'draft' | 'approved' | 'paid' | 'void';
export type DocStatus =
  InvoiceStatus | QuoteStatus | OrderStatus | PurchaseOrderStatus | BillStatus;
export type DocKind = 'quote' | 'order' | 'invoice' | 'purchase_order' | 'bill';
export const PURCHASE_KINDS = ['purchase_order', 'bill'] as const;
export const isPurchase = (kind: string): kind is 'purchase_order' | 'bill' =>
  kind === 'purchase_order' || kind === 'bill';

/** The statuses a document can be in (invoices and bills move on through their own steps). */
export const DOC_STATUSES = {
  quote: ['draft', 'sent', 'accepted', 'declined'],
  order: ['draft', 'confirmed', 'completed', 'cancelled'],
  invoice: ['draft', 'issued', 'paid', 'void'],
  purchase_order: ['draft', 'sent', 'received', 'cancelled'],
  bill: ['draft', 'approved', 'paid', 'void'],
} as const satisfies Record<DocKind, readonly DocStatus[]>;

/** Names for each kind of document: singular, plural, list page and the other party. */
export const DOC_KIND = {
  quote: { one: 'Quote', many: 'Quotes', path: '/books/quotes', party: 'Client' },
  order: { one: 'Sales order', many: 'Sales orders', path: '/books/orders', party: 'Client' },
  invoice: { one: 'Invoice', many: 'Invoices', path: '/books/invoices', party: 'Client' },
  purchase_order: {
    one: 'Purchase order',
    many: 'Purchase orders',
    path: '/books/purchase-orders',
    party: 'Supplier',
  },
  bill: { one: 'Supplier bill', many: 'Supplier bills', path: '/books/bills', party: 'Supplier' },
} as const satisfies Record<DocKind, { one: string; many: string; path: string; party: string }>;

export const asDocKind = (v: unknown): DocKind =>
  v === 'order' || v === 'invoice' || v === 'purchase_order' || v === 'bill' ? v : 'quote';

/** Whether a document's lines can still change (the database enforces the same rule). */
export function linesEditable(kind: DocKind, status: string): boolean {
  return kind === 'quote' ? status === 'draft' || status === 'sent' : status === 'draft';
}

/** What to show for an invoice: an issued invoice past its due date is overdue. */
export function invoiceState(
  status: InvoiceStatus,
  dueDate: string | null,
  today: string,
): InvoiceStatus | 'overdue' {
  if (status === 'issued' && dueDate && dueDate < today) return 'overdue';
  return status;
}

/** What to show for any document: an issued invoice or approved bill past its due date is overdue. */
export function docState(kind: string, status: string, dueDate: string | null, today: string) {
  const owing =
    (kind === 'invoice' && status === 'issued') || (kind === 'bill' && status === 'approved');
  return owing && dueDate && dueDate < today ? 'overdue' : status;
}

export type BillForSummary = { status: string; due_date: string | null; total: number };

/**
 * Bills to pay: approved and unpaid, split into overdue, due within the next seven days and
 * later. Amounts in pounds, worked out in pence.
 */
export function billsToPay(bills: BillForSummary[], today: string) {
  const week = new Date(`${today}T00:00:00Z`);
  week.setUTCDate(week.getUTCDate() + 7);
  const weekIso = week.toISOString().slice(0, 10);
  const out = { owed: 0, overdue: 0, dueThisWeek: 0, count: 0, overdueCount: 0 };
  for (const b of bills) {
    if (b.status !== 'approved') continue;
    const p = Math.round(b.total * 100);
    out.owed += p;
    out.count += 1;
    if (b.due_date && b.due_date < today) {
      out.overdue += p;
      out.overdueCount += 1;
    } else if (b.due_date && b.due_date <= weekIso) out.dueThisWeek += p;
  }
  return {
    ...out,
    owed: out.owed / 100,
    overdue: out.overdue / 100,
    dueThisWeek: out.dueThisWeek / 100,
  };
}

/** Days between two ISO dates (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export type InvoiceForSummary = {
  status: InvoiceStatus;
  issue_date: string | null;
  due_date: string | null;
  paid_on: string | null;
  total: number;
};
export type ExpenseForSummary = { spent_on: string; total: number; paid_by: string };

/**
 * The books at a glance for the period from `from` to `today` (inclusive). Cash in is by date
 * paid, invoiced by issue date; what's owed is everything issued and unpaid, whenever issued.
 * A rough guide for running the business, not a set of accounts.
 */
export function booksSummary(
  invoices: InvoiceForSummary[],
  expenses: ExpenseForSummary[],
  from: string,
  today: string,
  /** Supplier bills: a paid bill counts as spent on the day it was paid. */
  bills: { status: string; paid_on: string | null; total: number }[] = [],
) {
  const inRange = (d: string | null) => d !== null && d >= from && d <= today;
  let invoiced = 0;
  let paid = 0;
  let owed = 0;
  let overdue = 0;
  let overdueCount = 0;
  let owedCount = 0;
  for (const i of invoices) {
    const p = pence(i.total);
    if (i.status !== 'draft' && i.status !== 'void' && inRange(i.issue_date)) invoiced += p;
    if (i.status === 'paid' && inRange(i.paid_on)) paid += p;
    if (i.status === 'issued') {
      owed += p;
      owedCount += 1;
      if (invoiceState(i.status, i.due_date, today) === 'overdue') {
        overdue += p;
        overdueCount += 1;
      }
    }
  }
  let spent = 0;
  let owedToDirectors = 0;
  for (const e of expenses) {
    if (!inRange(e.spent_on)) continue;
    spent += pence(e.total);
    if (e.paid_by === 'personal') owedToDirectors += pence(e.total);
  }
  for (const b of bills) if (b.status === 'paid' && inRange(b.paid_on)) spent += pence(b.total);
  return {
    invoiced: pounds(invoiced),
    paid: pounds(paid),
    owed: pounds(owed),
    owedCount,
    overdue: pounds(overdue),
    overdueCount,
    spent: pounds(spent),
    personallyPaid: pounds(owedToDirectors),
    cashResult: pounds(paid - spent),
  };
}

// ---------------------------------------------------------------- import files

/** One CSV cell: quoted when it holds a comma, quote or line break; formula starts neutralised. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // A spreadsheet would run a cell starting with = + - @ as a formula (CSV injection).
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** dd/mm/yyyy, the UK date format both systems import. */
export function ukDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const money = (n: number) => n.toFixed(2);

export type ExportInvoice = {
  ref: string;
  customer: string;
  email: string | null;
  customer_reference: string | null;
  issue_date: string;
  due_date: string;
  lines: {
    description: string;
    quantity: number;
    unit_price: number;
    vat_code: VatCode;
    vat: number;
    net: number;
    is_credits: boolean;
  }[];
};

export type ExportExpense = {
  ref: string;
  supplier: string;
  spent_on: string;
  /** Supplier bills only: when it must be paid (an expense is already paid on the day). */
  due_date?: string | null;
  description: string;
  account_code: string;
  net: number;
  vat: number;
  /** Expenses carry an amount of VAT, not a code: the code is inferred from it. */
  vat_code: VatCode;
};

export type AccountCodes = { sales: string; credits: string };

/** Xero: Business > Invoices > Import (sales invoice template). One row per line. */
export function xeroInvoicesCsv(invoices: ExportInvoice[], codes: AccountCodes): string {
  const header = [
    '*ContactName',
    'EmailAddress',
    '*InvoiceNumber',
    'Reference',
    '*InvoiceDate',
    '*DueDate',
    '*Description',
    '*Quantity',
    '*UnitAmount',
    '*AccountCode',
    '*TaxType',
    'TaxAmount',
    'Currency',
  ];
  const rows = invoices.flatMap((i) =>
    i.lines.map((l) => [
      i.customer,
      i.email,
      i.ref,
      i.customer_reference,
      ukDate(i.issue_date),
      ukDate(i.due_date),
      l.description,
      l.quantity,
      money(l.unit_price),
      l.is_credits ? codes.credits : codes.sales,
      XERO_TAX[l.vat_code].income,
      money(l.vat),
      'GBP',
    ]),
  );
  return toCsv(header, rows);
}

/**
 * Xero: Business > Bills to pay > Import (bill template). Each expense is one bill; a supplier
 * bill is one row per line, sharing its number.
 */
export function xeroBillsCsv(expenses: ExportExpense[]): string {
  const header = [
    '*ContactName',
    '*InvoiceNumber',
    '*InvoiceDate',
    '*DueDate',
    '*Description',
    '*Quantity',
    '*UnitAmount',
    '*AccountCode',
    '*TaxType',
    'TaxAmount',
    'Currency',
  ];
  const rows = expenses.map((e) => [
    e.supplier,
    e.ref,
    ukDate(e.spent_on),
    ukDate(e.due_date ?? e.spent_on),
    e.description,
    1,
    money(e.net),
    e.account_code,
    XERO_TAX[e.vat_code].expense,
    money(e.vat),
    'GBP',
  ]);
  return toCsv(header, rows);
}

/**
 * QuickBooks Online: Settings > Import data > Invoices. Amounts exclude VAT. Each line names the
 * product or service it is for, which decides the account in QuickBooks.
 */
export function quickbooksInvoicesCsv(invoices: ExportInvoice[], items: AccountCodes): string {
  const header = [
    'InvoiceNo',
    'Customer',
    'InvoiceDate',
    'DueDate',
    'Memo',
    'Item(Product/Service)',
    'ItemDescription',
    'ItemQuantity',
    'ItemRate',
    'ItemAmount',
    'ItemTaxCode',
    'ItemTaxAmount',
  ];
  const rows = invoices.flatMap((i) =>
    i.lines.map((l) => [
      i.ref,
      i.customer,
      ukDate(i.issue_date),
      ukDate(i.due_date),
      i.customer_reference,
      l.is_credits ? items.credits : items.sales,
      l.description,
      l.quantity,
      money(l.unit_price),
      money(l.net),
      QBO_TAX[l.vat_code],
      money(l.vat),
    ]),
  );
  return toCsv(header, rows);
}

/**
 * QuickBooks Online: Settings > Import data > Bills. Amounts exclude VAT. Rows sharing a BillNo
 * become one bill with several lines.
 */
export function quickbooksBillsCsv(expenses: ExportExpense[]): string {
  const header = [
    'BillNo',
    'Supplier',
    'BillDate',
    'DueDate',
    'Account',
    'LineDescription',
    'LineAmount',
    'LineTaxCode',
    'LineTaxAmount',
  ];
  const rows = expenses.map((e) => [
    e.ref,
    e.supplier,
    ukDate(e.spent_on),
    ukDate(e.due_date ?? e.spent_on),
    e.account_code,
    e.description,
    money(e.net),
    QBO_TAX[e.vat_code],
    money(e.vat),
  ]);
  return toCsv(header, rows);
}

/** The VAT code an expense's amounts imply (20% or 5% of net, else no VAT). */
export function expenseVatCode(net: number, vat: number, vatRegistered: boolean): VatCode {
  if (!vatRegistered || vat === 0) return 'none';
  if (Math.abs(roundPounds(net * 0.2) - vat) <= 0.02) return 'standard';
  if (Math.abs(roundPounds(net * 0.05) - vat) <= 0.02) return 'reduced';
  return 'standard';
}

/** A stable reference for an expense in the accounting system, e.g. EXP-20261203-1a2b3c. */
export function expenseRef(id: string, spentOn: string): string {
  return `EXP-${spentOn.replace(/-/g, '')}-${id.slice(0, 6)}`;
}

// ---------------------------------------------------------------- management profit and loss

export type PnlInvoiceLine = { issue_date: string; net: number; is_credits: boolean };
export type PnlExpense = {
  spent_on: string;
  net: number;
  vat: number;
  category: string;
  pl_group: string;
};
export type PnlRow = { label: string; values: number[]; total: number; kind: 'line' | 'subtotal' };
export type Pnl = {
  months: string[];
  income: PnlRow[];
  incomeTotal: PnlRow;
  costGroups: { label: string; rows: PnlRow[]; subtotal: PnlRow }[];
  costTotal: PnlRow;
  profit: PnlRow;
};

function row(
  label: string,
  months: string[],
  pennies: Map<string, number>,
  kind: PnlRow['kind'] = 'line',
): PnlRow {
  const values = months.map((m) => (pennies.get(m) ?? 0) / 100);
  const total = months.reduce((s, m) => s + (pennies.get(m) ?? 0), 0) / 100;
  return { label, values, total, kind };
}

function addRows(
  label: string,
  rows: PnlRow[],
  sign = 1,
  kind: PnlRow['kind'] = 'subtotal',
): PnlRow {
  const n = rows[0]?.values.length ?? 0;
  const values = Array.from(
    { length: n },
    (_, i) => rows.reduce((s, r) => s + sign * Math.round(r.values[i]! * 100), 0) / 100,
  );
  const total = rows.reduce((s, r) => s + sign * Math.round(r.total * 100), 0) / 100;
  return { label, values, total, kind };
}

/**
 * A management profit and loss by calendar month. Income is invoiced work by invoice date (issued
 * or paid invoices only, before VAT) plus Ingot income released from deferred income (work done
 * and expiries). Ingot packs themselves are not income when invoiced. Costs are expenses by date,
 * before VAT when the company is VAT registered (VAT is then reclaimed), otherwise the full amount.
 */
export function profitAndLoss(input: {
  months: string[];
  invoiceLines: PnlInvoiceLine[];
  ingotReleased: Map<string, number>;
  expenses: PnlExpense[];
  vatRegistered: boolean;
}): Pnl {
  const { months } = input;
  const inMonths = new Set(months);
  const bump = (map: Map<string, number>, month: string, p: number) =>
    map.set(month, (map.get(month) ?? 0) + p);

  const work = new Map<string, number>();
  for (const l of input.invoiceLines) {
    const m = l.issue_date.slice(0, 7);
    if (!l.is_credits && inMonths.has(m)) bump(work, m, Math.round(l.net * 100));
  }
  const ingots = new Map<string, number>();
  for (const [m, v] of input.ingotReleased) if (inMonths.has(m)) ingots.set(m, Math.round(v * 100));
  const income = [
    row('Consultancy and other work invoiced', months, work),
    row('Ingot work delivered and expired', months, ingots),
  ];
  const incomeTotal = addRows('Total income', income);

  const byCategory = new Map<string, { group: string; pennies: Map<string, number> }>();
  for (const e of input.expenses) {
    const m = e.spent_on.slice(0, 7);
    if (!inMonths.has(m)) continue;
    const cost = Math.round((input.vatRegistered ? e.net : e.net + e.vat) * 100);
    const entry = byCategory.get(e.category) ?? { group: e.pl_group, pennies: new Map() };
    bump(entry.pennies, m, cost);
    byCategory.set(e.category, entry);
  }
  const costGroups = PL_GROUPS.map((g) => {
    const rows = [...byCategory.entries()]
      .filter(([, v]) =>
        (PL_GROUPS as readonly string[]).includes(v.group) ? v.group === g : g === 'other',
      )
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, v]) => row(name, months, v.pennies));
    return {
      label: PL_GROUP_LABEL[g],
      rows,
      subtotal: addRows(`Total ${PL_GROUP_LABEL[g].toLowerCase()}`, rows),
    };
  }).filter((g) => g.rows.length > 0);
  const costTotal = addRows(
    'Total costs',
    costGroups.map((g) => g.subtotal),
  );
  const profit = {
    ...addRows('Profit before payroll, depreciation and tax', [incomeTotal]),
    values: incomeTotal.values.map(
      (v, i) => (Math.round(v * 100) - Math.round((costTotal.values[i] ?? 0) * 100)) / 100,
    ),
    total: (Math.round(incomeTotal.total * 100) - Math.round(costTotal.total * 100)) / 100,
  };
  return { months, income, incomeTotal, costGroups, costTotal, profit };
}

/**
 * What sales has won and Books hasn't invoiced yet: confirmed or completed sales orders, and
 * accepted quotes that went straight to work without an order, that no invoice (other than a
 * void one) was made from. Pure, so it is unit-tested.
 */
export function readyToInvoice<
  T extends { id: string; kind: string; status: string; source_id: string | null },
>(docs: T[]): T[] {
  const madeFrom = new Map<string, string[]>();
  for (const d of docs) {
    if (!d.source_id) continue;
    if (d.kind === 'invoice' && d.status === 'void') continue;
    if (d.kind === 'order' && d.status === 'cancelled') continue;
    madeFrom.set(d.source_id, [...(madeFrom.get(d.source_id) ?? []), d.kind]);
  }
  return docs.filter((d) => {
    const children = madeFrom.get(d.id) ?? [];
    if (d.kind === 'order') {
      return (
        (d.status === 'confirmed' || d.status === 'completed') && !children.includes('invoice')
      );
    }
    if (d.kind === 'quote') return d.status === 'accepted' && children.length === 0;
    return false;
  });
}
