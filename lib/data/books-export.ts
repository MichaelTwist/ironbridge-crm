import 'server-only';
import {
  expenseRef,
  expenseVatCode,
  quickbooksBillsCsv,
  quickbooksInvoicesCsv,
  xeroBillsCsv,
  xeroInvoicesCsv,
  type ExportExpense,
  type ExportInvoice,
  type VatCode,
} from '@/lib/books';
import { supabaseServer } from '@/lib/supabase/server';
import { loadBooksSetting } from './books';
import { must } from './db';

export type System = 'xero' | 'quickbooks';
export const isSystem = (v: unknown): v is System => v === 'xero' || v === 'quickbooks';

/** Issued or paid invoices, approved or paid supplier bills, and expenses not yet sent. */
export async function pendingForExport(system: System) {
  const supabase = await supabaseServer();
  const [syncRes, invRes, expRes, billRes] = await Promise.all([
    supabase.from('books_sync').select('record_type, record_id').eq('system', system).limit(10000),
    supabase
      .from('sales_document')
      .select('id, ref, status, title, issue_date')
      .eq('kind', 'invoice')
      .neq('status', 'draft')
      .order('ref')
      .limit(5000),
    supabase
      .from('expense')
      .select('id, spent_on, supplier, description')
      .order('spent_on')
      .limit(5000),
    supabase
      .from('sales_document')
      .select('id, ref, status, title, issue_date')
      .eq('kind', 'bill')
      .in('status', ['approved', 'paid', 'void'])
      .order('ref')
      .limit(5000),
  ]);
  const synced = new Set(
    must(syncRes, 'export history').map((r) => `${r.record_type}:${r.record_id}`),
  );
  const invoices = must(invRes, 'invoices');
  const bills = must(billRes, 'bills');
  return {
    invoices: invoices.filter((i) => i.status !== 'void' && !synced.has(`invoice:${i.id}`)),
    bills: bills.filter((b) => b.status !== 'void' && !synced.has(`bill:${b.id}`)),
    // Sent, then voided here: the accounting system needs voiding by hand.
    voidedAfterSending: [
      ...invoices.filter((i) => i.status === 'void' && synced.has(`invoice:${i.id}`)),
      ...bills.filter((b) => b.status === 'void' && synced.has(`bill:${b.id}`)),
    ],
    expenses: must(expRes, 'expenses').filter((e) => !synced.has(`expense:${e.id}`)),
  };
}

/** The import files for one export batch, rebuilt from the records each time it is downloaded. */
export async function exportFiles(batchId: string) {
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('books_sync')
      .select('system, record_type, record_id, created_at')
      .eq('batch_id', batchId),
    'export',
  );
  if (rows.length === 0) return null;
  const system = rows[0]!.system as System;
  const invoiceIds = rows.filter((r) => r.record_type === 'invoice').map((r) => r.record_id);
  const expenseIds = rows.filter((r) => r.record_type === 'expense').map((r) => r.record_id);
  const billIds = rows.filter((r) => r.record_type === 'bill').map((r) => r.record_id);
  const settings = await loadBooksSetting();

  const invoices: ExportInvoice[] = [];
  if (invoiceIds.length) {
    const docs = must(
      await supabase
        .from('sales_document')
        .select(
          'id, ref, issue_date, due_date, customer_reference, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(name, email)',
        )
        .in('id', invoiceIds)
        .order('ref'),
      'invoices',
    );
    const lines = must(
      await supabase
        .from('sales_line')
        .select(
          'document_id, position, description, quantity, unit_price, vat_code, net, vat, is_credits',
        )
        .in('document_id', invoiceIds)
        .order('position')
        .order('created_at'),
      'invoice lines',
    );
    for (const d of docs) {
      if (!d.ref || !d.issue_date || !d.due_date) continue;
      invoices.push({
        ref: d.ref,
        customer: d.organisation?.name ?? 'Unknown client',
        email: d.organisation?.email ?? null,
        customer_reference: d.customer_reference,
        issue_date: d.issue_date,
        due_date: d.due_date,
        lines: lines
          .filter((l) => l.document_id === d.id)
          .map((l) => ({
            description: l.description,
            quantity: Number(l.quantity),
            unit_price: Number(l.unit_price),
            vat_code: l.vat_code as VatCode,
            net: Number(l.net),
            vat: Number(l.vat),
            is_credits: l.is_credits,
          })),
      });
    }
  }

  const expenses: ExportExpense[] = [];
  if (expenseIds.length) {
    const rowsE = must(
      await supabase
        .from('expense')
        .select(
          'id, spent_on, supplier, description, net, vat, category:expense_category!expense_tenant_id_category_id_fkey(account_code)',
        )
        .in('id', expenseIds)
        .order('spent_on'),
      'expenses',
    );
    for (const e of rowsE) {
      const net = Number(e.net);
      const vat = Number(e.vat);
      const vatCode = expenseVatCode(net, vat, settings.vat_registered);
      expenses.push({
        ref: expenseRef(e.id, e.spent_on),
        supplier: e.supplier,
        spent_on: e.spent_on,
        description: e.description,
        account_code: e.category?.account_code ?? '429',
        // Not VAT registered: the whole amount is the cost.
        net: vatCode === 'none' ? Math.round((net + vat) * 100) / 100 : net,
        vat: vatCode === 'none' ? 0 : vat,
        vat_code: vatCode,
      });
    }
  }

  // Supplier bills: one row per line, sharing the bill's number, each with its category's account.
  let billCount = 0;
  if (billIds.length) {
    const docs = must(
      await supabase
        .from('sales_document')
        .select(
          'id, ref, issue_date, due_date, customer_reference, organisation:organisation!sales_document_tenant_id_organisation_id_fkey(name)',
        )
        .in('id', billIds)
        .order('ref'),
      'bills',
    );
    const lines = must(
      await supabase
        .from('sales_line')
        .select(
          'document_id, description, vat_code, net, vat, category:expense_category!sales_line_category_fkey(account_code)',
        )
        .in('document_id', billIds)
        .order('position')
        .order('created_at'),
      'bill lines',
    );
    for (const d of docs) {
      if (!d.ref || !d.issue_date) continue;
      billCount += 1;
      for (const l of lines.filter((x) => x.document_id === d.id)) {
        const net = Number(l.net);
        const vat = Number(l.vat);
        const reclaim = settings.vat_registered;
        expenses.push({
          // The supplier's own invoice number is what the accounts know the bill by.
          ref: d.customer_reference ?? d.ref,
          supplier: d.organisation?.name ?? 'Unknown supplier',
          spent_on: d.issue_date,
          due_date: d.due_date,
          description: `${l.description} (${d.ref})`,
          account_code: l.category?.account_code ?? 'Sundry expenses',
          net: reclaim ? net : Math.round((net + vat) * 100) / 100,
          vat: reclaim ? vat : 0,
          vat_code: reclaim ? (l.vat_code as VatCode) : 'none',
        });
      }
    }
  }

  const codes = { sales: settings.sales_account_code, credits: settings.credits_account_code };
  return {
    system,
    createdAt: rows[0]!.created_at,
    invoiceCount: invoices.length,
    expenseCount: expenseIds.length,
    billCount,
    invoicesCsv:
      system === 'xero' ? xeroInvoicesCsv(invoices, codes) : quickbooksInvoicesCsv(invoices, codes),
    expensesCsv: system === 'xero' ? xeroBillsCsv(expenses) : quickbooksBillsCsv(expenses),
  };
}
