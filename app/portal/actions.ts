'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fieldErrors, formObject, gateSignoffSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const MESSAGES: Record<string, string> = {
  '23514': 'This stage is not ready to sign off yet.',
  '23505': 'This stage is already signed off.',
  '42501': 'You can only sign off your own work.',
};

/** The client signs off a finished stage, or withdraws a sign-off. The database checks both. */
async function record(kind: 'sign' | 'withdraw', formData: FormData): Promise<FormState> {
  const raw = formObject(formData);
  const parsed = gateSignoffSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc(
    kind === 'sign' ? 'portal_sign_gate' : 'portal_withdraw_gate',
    {
      p_engagement: parsed.data.engagement_id,
      p_stage: parsed.data.stage_id,
      p_name: parsed.data.signed_name,
      p_note: parsed.data.note || undefined,
    },
  );
  if (error)
    return { error: MESSAGES[error.code] ?? 'That did not save. Please try again.', values: raw };
  revalidatePath('/portal');
  redirect(`/portal?${kind === 'sign' ? 'signed' : 'withdrawn'}=1`);
}

export async function signGate(_prev: FormState, formData: FormData) {
  return record('sign', formData);
}

export async function withdrawGate(_prev: FormState, formData: FormData) {
  return record('withdraw', formData);
}
