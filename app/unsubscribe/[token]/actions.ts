'use server';

import { redirect } from 'next/navigation';
import { supabaseNoSession } from '@/lib/supabase/server';

const TOKEN = /^[0-9a-f]{48}$/;

/** The Unsubscribe button. Needs no sign-in: the token in the link is the permission. */
export async function unsubscribe(formData: FormData) {
  const token = String(formData.get('token') ?? '');
  if (!TOKEN.test(token)) redirect('/unsubscribe/done?ok=0');
  const { data, error } = await supabaseNoSession().rpc('unsubscribe_email', { p_token: token });
  if (error) console.error(`[db] unsubscribe_email: ${error.code}`);
  redirect(`/unsubscribe/done?ok=${!error && data === true ? 1 : 0}`);
}
