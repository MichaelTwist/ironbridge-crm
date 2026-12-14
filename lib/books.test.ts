import { describe, expect, it } from 'vitest';
import {
  billsToPay,
  booksSummary,
  docState,
  readyToInvoice,
  csvCell,
  expenseRef,
  expenseVatCode,
  invoiceState,
  lineAmounts,
  profitAndLoss,
  quickbooksBillsCsv,
  quickbooksInvoicesCsv,
  roundPounds,
  ukDate,
  xeroBillsCsv,
  xeroInvoicesCsv,
  type ExportInvoice,
} from './books';

describe('lineAmounts', () => {
  it('matches the database: net rounded to the penny, then VAT on the net', () => {
    expect(lineAmounts(2.5, 99.99, 'standard')).toEqual({ net: 249.98, vat: 50, total: 299.98 });
    expect(lineAmounts(3, 0.1, 'reduced')).toEqual({ net: 0.3, vat: 0.02, total: 0.32 });
    expect(lineAmounts(1, 100, 'none')).toEqual({ net: 100, vat: 0, total: 100 });
  });
  it('rounds half away from zero, including discounts', () => {
    expect(roundPounds(0.125)).toBe(0.13);
    expect(roundPounds(-0.125)).toBe(-0.13);
    expect(lineAmounts(1, -50, 'standard')).toEqual({ net: -50, vat: -10, total: -60 });
  });
});

describe('invoiceState', () => {
  it('shows an issued invoice past its due date as overdue', () => {
    expect(invoiceState('issued', '2026-12-01', '2026-12-02')).toBe('overdue');
    expect(invoiceState('issued', '2026-12-02', '2026-12-02')).toBe('issued');
    expect(invoiceState('paid', '2026-12-01', '2026-12-10')).toBe('paid');
  });
});

describe('booksSummary', () => {
  it('counts invoiced by issue date, cash by date paid, and what is owed whenever issued', () => {
    const s = booksSummary(
      [
        {
          status: 'paid',
          issue_date: '2026-11-01',
          due_date: '2026-12-01',
          paid_on: '2026-11-20',
          total: 1200,
        },
        {
          status: 'issued',
          issue_date: '2026-10-01',
          due_date: '2026-10-31',
          paid_on: null,
          total: 600.1,
        },
        {
          status: 'issued',
          issue_date: '2026-12-01',
          due_date: '2026-12-31',
          paid_on: null,
          total: 0.2,
        },
        { status: 'void', issue_date: '2026-12-01', due_date: null, paid_on: null, total: 999 },
        { status: 'draft', issue_date: null, due_date: null, paid_on: null, total: 50 },
      ],
      [
        { spent_on: '2026-11-05', total: 24, paid_by: 'company' },
        { spent_on: '2026-11-06', total: 10.5, paid_by: 'personal' },
        { spent_on: '2025-01-01', total: 1000, paid_by: 'company' },
      ],
      '2026-11-01',
      '2026-12-13',
    );
    expect(s).toEqual({
      invoiced: 1200.2,
      paid: 1200,
      owed: 600.3,
      owedCount: 2,
      overdue: 600.1,
      overdueCount: 1,
      spent: 34.5,
      personallyPaid: 10.5,
      cashResult: 1165.5,
    });
  });
});

describe('csv', () => {
  it('quotes commas, quotes and line breaks, and neutralises formulas', () => {
    expect(csvCell('Example, Ltd')).toBe('"Example, Ltd"');
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
  });
  it('writes UK dates', () => {
    expect(ukDate('2026-12-05')).toBe('05/12/2026');
  });
});

const invoice: ExportInvoice = {
  ref: 'INV-2026-001',
  customer: 'Example Client Ltd',
  email: 'accounts@example.com',
  customer_reference: 'PO 123',
  issue_date: '2026-12-05',
  due_date: '2027-01-04',
  lines: [
    {
      description: 'Process mapping',
      quantity: 2,
      unit_price: 450,
      vat_code: 'standard',
      net: 900,
      vat: 180,
      is_credits: false,
    },
    {
      description: '20 Ingots',
      quantity: 20,
      unit_price: 100,
      vat_code: 'standard',
      net: 2000,
      vat: 400,
      is_credits: true,
    },
  ],
};

describe('Xero files', () => {
  it('writes one row per invoice line, with credit packs to their own account', () => {
    const lines = xeroInvoicesCsv([invoice], { sales: '200', credits: '835' }).trim().split('\r\n');
    expect(lines[0]).toContain('*ContactName');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      'Example Client Ltd,accounts@example.com,INV-2026-001,PO 123,05/12/2026,04/01/2027,Process mapping,2,450.00,200,20% (VAT on Income),180.00,GBP',
    );
    expect(lines[2]).toContain(',835,');
  });
  it('writes each expense as a bill', () => {
    const csv = xeroBillsCsv([
      {
        ref: 'EXP-20261203-abc123',
        supplier: 'Example Software Ltd',
        spent_on: '2026-12-03',
        description: 'Plan',
        account_code: '485',
        net: 20,
        vat: 4,
        vat_code: 'standard',
      },
    ]);
    expect(csv.split('\r\n')[1]).toBe(
      'Example Software Ltd,EXP-20261203-abc123,03/12/2026,03/12/2026,Plan,1,20.00,485,20% (VAT on Expenses),4.00,GBP',
    );
  });
});

describe('QuickBooks files', () => {
  it('writes invoices and bills with UK VAT codes', () => {
    const rows = quickbooksInvoicesCsv([invoice], {
      sales: 'Consultancy services',
      credits: 'Ingot packs',
    }).split('\r\n');
    expect(rows[1]).toBe(
      'INV-2026-001,Example Client Ltd,05/12/2026,04/01/2027,PO 123,Consultancy services,Process mapping,2,450.00,900.00,20.0% S,180.00',
    );
    expect(rows[2]).toContain(',Ingot packs,20 Ingots,');
    expect(
      quickbooksBillsCsv([
        {
          ref: 'EXP-1',
          supplier: 'Example Rail',
          spent_on: '2026-12-03',
          description: 'Train',
          account_code: '493',
          net: 50,
          vat: 0,
          vat_code: 'none',
        },
      ]).split('\r\n')[1],
    ).toBe('EXP-1,Example Rail,03/12/2026,03/12/2026,493,Train,50.00,No VAT,0.00');
  });
});

describe('expenses', () => {
  it('infers the VAT code from the amounts, and none when not VAT registered', () => {
    expect(expenseVatCode(20, 4, true)).toBe('standard');
    expect(expenseVatCode(100, 5, true)).toBe('reduced');
    expect(expenseVatCode(100, 0, true)).toBe('none');
    expect(expenseVatCode(20, 4, false)).toBe('none');
  });
  it('gives each expense a stable reference', () => {
    expect(expenseRef('1a2b3c4d-0000-4000-8000-000000000000', '2026-12-03')).toBe(
      'EXP-20261203-1a2b3c',
    );
  });
});

describe('profitAndLoss', () => {
  it('counts invoiced work and released Ingots as income, groups costs, and leaves Ingot packs out', () => {
    const p = profitAndLoss({
      months: ['2026-11', '2026-12'],
      invoiceLines: [
        { issue_date: '2026-11-03', net: 1000, is_credits: false },
        { issue_date: '2026-12-01', net: 2000, is_credits: true },
        { issue_date: '2026-10-01', net: 999, is_credits: false },
      ],
      ingotReleased: new Map([['2026-12', 450]]),
      expenses: [
        {
          spent_on: '2026-11-05',
          net: 20,
          vat: 4,
          category: 'Software and subscriptions',
          pl_group: 'it',
        },
        { spent_on: '2026-12-05', net: 50, vat: 0, category: 'Travel', pl_group: 'travel' },
      ],
      vatRegistered: false,
    });
    expect(p.incomeTotal.values).toEqual([1000, 450]);
    expect(p.costGroups.map((g) => g.label)).toEqual([
      'Travel and subsistence',
      'IT and communications',
    ]);
    expect(p.costTotal.values).toEqual([24, 50]);
    expect(p.profit.values).toEqual([976, 400]);
    expect(p.profit.total).toBe(1376);
  });
  it('counts costs before VAT once VAT registered', () => {
    const p = profitAndLoss({
      months: ['2026-11'],
      invoiceLines: [],
      ingotReleased: new Map(),
      expenses: [{ spent_on: '2026-11-05', net: 20, vat: 4, category: 'Software', pl_group: 'it' }],
      vatRegistered: true,
    });
    expect(p.costTotal.total).toBe(20);
  });
});

describe('readyToInvoice', () => {
  const doc = (id: string, kind: string, status: string, source_id: string | null = null) => ({
    id,
    kind,
    status,
    source_id,
  });
  it('lists confirmed and completed orders with no invoice', () => {
    const ready = readyToInvoice([
      doc('o1', 'order', 'confirmed'),
      doc('o2', 'order', 'completed'),
      doc('o3', 'order', 'draft'),
      doc('o4', 'order', 'cancelled'),
    ]);
    expect(ready.map((d) => d.id)).toEqual(['o1', 'o2']);
  });
  it('drops an order once it has an invoice, but not a void one', () => {
    const ready = readyToInvoice([
      doc('o1', 'order', 'confirmed'),
      doc('i1', 'invoice', 'draft', 'o1'),
      doc('o2', 'order', 'confirmed'),
      doc('i2', 'invoice', 'void', 'o2'),
    ]);
    expect(ready.map((d) => d.id)).toEqual(['o2']);
  });
  it('lists accepted quotes only when nothing was made from them', () => {
    const ready = readyToInvoice([
      doc('q1', 'quote', 'accepted'),
      doc('q2', 'quote', 'accepted'),
      doc('o1', 'order', 'draft', 'q2'),
      doc('q3', 'quote', 'sent'),
      doc('q4', 'quote', 'accepted'),
      doc('o2', 'order', 'cancelled', 'q4'),
    ]);
    expect(ready.map((d) => d.id)).toEqual(['q1', 'q4']);
  });
});

describe('purchasing', () => {
  it('counts a paid bill as spent on the day it was paid', () => {
    const s = booksSummary([], [], '2026-12-01', '2026-12-31', [
      { status: 'paid', paid_on: '2026-12-10', total: 1500 },
      { status: 'approved', paid_on: null, total: 99 },
      { status: 'paid', paid_on: '2026-11-30', total: 50 },
    ]);
    expect(s.spent).toBe(1500);
    expect(s.cashResult).toBe(-1500);
  });

  it('shows an approved bill past its due date as overdue, like an issued invoice', () => {
    expect(docState('bill', 'approved', '2026-12-01', '2026-12-14')).toBe('overdue');
    expect(docState('bill', 'approved', '2026-12-20', '2026-12-14')).toBe('approved');
    expect(docState('bill', 'paid', '2026-12-01', '2026-12-14')).toBe('paid');
    expect(docState('invoice', 'issued', '2026-12-01', '2026-12-14')).toBe('overdue');
    expect(docState('purchase_order', 'sent', '2026-12-01', '2026-12-14')).toBe('sent');
  });

  it('totals bills to pay by overdue, due this week and later, in pence', () => {
    const today = '2026-12-14';
    const out = billsToPay(
      [
        { status: 'approved', due_date: '2026-12-10', total: 100.1 },
        { status: 'approved', due_date: '2026-12-21', total: 0.2 },
        { status: 'approved', due_date: '2027-01-30', total: 50 },
        { status: 'paid', due_date: '2026-12-01', total: 999 },
        { status: 'draft', due_date: '2026-12-01', total: 999 },
      ],
      today,
    );
    expect(out).toEqual({
      owed: 150.3,
      overdue: 100.1,
      dueThisWeek: 0.2,
      count: 3,
      overdueCount: 1,
    });
  });

  it('gives a supplier bill its own due date in the import files', () => {
    const bill = {
      ref: 'SUP-7781',
      supplier: 'Example Supplies Ltd',
      spent_on: '2026-12-05',
      due_date: '2027-01-04',
      description: 'Laptop (BILL-2026-001)',
      account_code: 'Small IT equipment',
      net: 1600,
      vat: 320,
      vat_code: 'standard' as const,
    };
    expect(quickbooksBillsCsv([bill])).toContain(
      'SUP-7781,Example Supplies Ltd,05/12/2026,04/01/2027',
    );
    expect(xeroBillsCsv([bill])).toContain('Example Supplies Ltd,SUP-7781,05/12/2026,04/01/2027');
  });
});
