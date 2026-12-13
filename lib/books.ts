/**
 * Books: VAT, invoice states, the money summary and the import files for the accounting system.
 * Pure functions (no database), so they are tested on their own. The database works out line
 * amounts the same way (sales_line.net and .vat), and lineAmounts() mirrors it for previews.
 */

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

/** What to show for an invoice: an issued invoice past its due date is overdue. */
export function invoiceState(
  status: InvoiceStatus,
  dueDate: string | null,
  today: string,
): InvoiceStatus | 'overdue' {
  if (status === 'issued' && dueDate && dueDate < today) return 'overdue';
  return status;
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

/** Xero: Business > Bills to pay > Import (bill template). Each expense is one bill. */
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
    ukDate(e.spent_on),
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

/** QuickBooks Online: Settings > Import data > Invoices. Amounts exclude VAT. */
export function quickbooksInvoicesCsv(invoices: ExportInvoice[]): string {
  const header = [
    'InvoiceNo',
    'Customer',
    'InvoiceDate',
    'DueDate',
    'Memo',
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

/** QuickBooks Online: Settings > Import data > Bills. Amounts exclude VAT. */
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
    ukDate(e.spent_on),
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
