'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { isSystem, pendingForExport } from '@/lib/data/books-export';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * Records everything not yet sent to the chosen system as one batch, then opens the batch so its
 * files can be downloaded. Admins only (the database enforces it too).
 */
export async function createExport(formData: FormData) {
  const session = await requireWriter();
  const system = formData.get('system');
  if (!isSystem(system)) redirect('/books/export');
  if (session.role !== 'admin') redirect(`/books/export?system=${system}&problem=admin`);
  const pending = await pendingForExport(system);
  const batchId = crypto.randomUUID();
  const rows = [
    ...pending.invoices.map((i) => ({ record_type: 'invoice', record_id: i.id })),
    ...pending.expenses.map((e) => ({ record_type: 'expense', record_id: e.id })),
    ...pending.bills.map((b) => ({ record_type: 'bill', record_id: b.id })),
  ].map((r) => ({ ...r, tenant_id: session.tenantId, batch_id: batchId, system, method: 'file' }));
  if (rows.length === 0) redirect(`/books/export?system=${system}&problem=nothing`);
  const supabase = await supabaseServer();
  const { error } = await supabase.from('books_sync').insert(rows);
  if (error) {
    console.error(`[db] export: ${error.code} ${error.message}`);
    redirect(`/books/export?system=${system}&problem=failed`);
  }
  revalidatePath('/books/export');
  redirect(`/books/export?system=${system}&batch=${batchId}`);
}
