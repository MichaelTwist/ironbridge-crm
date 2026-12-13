'use server';

import { revalidatePath } from 'next/cache';
import { requireSession, requireWriter } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';

/** Records an opt-out given another way (phone, in person). Any writer. */
export async function recordEmailOptOut(formData: FormData) {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('contact')
    .update({ email_opt_out_at: new Date().toISOString() })
    .eq('id', id)
    .is('email_opt_out_at', null);
  if (error) throw new Error(`Could not record the opt-out (${error.code})`);
  revalidatePath(`/contacts/${id}`);
}

/** Clears an unsubscribe when the person asks to hear from us again. Admins only (the database checks). */
export async function clearEmailOptOut(formData: FormData) {
  const session = await requireSession();
  const id = formData.get('id');
  if (session.role !== 'admin' || !isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('contact').update({ email_opt_out_at: null }).eq('id', id);
  if (error) throw new Error(`Could not clear the unsubscribe (${error.code})`);
  revalidatePath(`/contacts/${id}`);
}
