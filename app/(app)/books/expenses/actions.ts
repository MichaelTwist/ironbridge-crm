'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { loadBooksSetting } from '@/lib/data/books';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { expenseSchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

export async function saveExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const settings = await loadBooksSetting();
  // Without VAT registration the whole amount is the cost: there is no VAT to reclaim.
  const parsed = expenseSchema.safeParse(settings.vat_registered ? raw : { ...raw, vat: '0' });
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  if (raw.id) {
    if (!isUuid(raw.id)) return { error: 'That expense no longer exists.' };
    const { error } = await supabase.from('expense').update(parsed.data).eq('id', raw.id);
    if (error) return { ...dbErrorState(error, 'expense'), values: raw };
  } else {
    const { error } = await supabase
      .from('expense')
      .insert({ ...parsed.data, tenant_id: session.tenantId });
    if (error) return { ...dbErrorState(error, 'expense'), values: raw };
  }
  revalidatePath('/books', 'layout');
  redirect('/books/expenses?saved=1');
}

export async function deleteExpense(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) redirect('/books/expenses');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('expense').delete().eq('id', id);
  if (error) throw new Error(`Could not delete the expense (${error.code})`);
  revalidatePath('/books', 'layout');
  redirect('/books/expenses?saved=deleted');
}
