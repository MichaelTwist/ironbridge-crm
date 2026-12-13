'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireWriter } from '@/lib/auth/session';
import { PL_GROUPS } from '@/lib/books';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { booksSettingSchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const ADMIN = { error: 'Only an admin can change the book settings.' };

export async function saveBooksSetting(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (session.role !== 'admin') return { ...ADMIN, values: raw };
  const parsed = booksSettingSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('books_setting')
    .update(parsed.data)
    .eq('tenant_id', session.tenantId);
  if (error) return { ...dbErrorState(error, 'settings'), values: raw };
  revalidatePath('/books', 'layout');
  redirect('/settings/books?saved=settings');
}

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60, 'Keep this under 60 characters'),
  account_code: z
    .string()
    .trim()
    .min(1, 'Account code is required')
    .max(100, 'Keep this under 100 characters'),
  pl_group: z.enum(PL_GROUPS),
  archived: z.preprocess((v) => v === 'on', z.boolean()),
});

/** Adds an expense category, or saves one (name, account code, hidden or not). */
export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (session.role !== 'admin') return { ...ADMIN, values: raw };
  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  if (raw.id) {
    if (!isUuid(raw.id)) return { error: 'That category no longer exists.' };
    const { error } = await supabase.from('expense_category').update(parsed.data).eq('id', raw.id);
    if (error) return { ...dbErrorState(error, 'category'), values: raw };
  } else {
    const { error } = await supabase.from('expense_category').insert({
      ...parsed.data,
      tenant_id: session.tenantId,
      sort_order: 1000,
    });
    if (error) return { ...dbErrorState(error, 'category'), values: raw };
  }
  revalidatePath('/settings/books');
  redirect('/settings/books?saved=category');
}
