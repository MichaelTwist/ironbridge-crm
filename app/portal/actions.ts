'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fieldErrors, formObject, gateSignoffSchema, type FormState } from '@/lib/schemas';
import { MapComment } from '@/lib/map-schemas';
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

const MAP_MESSAGES: Record<string, string> = {
  '23505': 'This map is already signed off.',
  '42501': 'You can only comment on or sign off your own maps.',
  P0001: 'Only the "as is" map is signed off.',
};

/** A client's comment on a published process map, or one of its steps. Permanent once added. */
export async function commentOnMap(mapId: string, form: FormData) {
  const parsed = MapComment.safeParse({
    body: form.get('body'),
    step_id: form.get('step_id') || null,
  });
  let code: string | null;
  if (!parsed.success) code = 'length';
  else {
    const supabase = await supabaseServer();
    const { error } = await supabase.rpc('portal_map_comment', {
      p_map: mapId,
      p_step: (parsed.data.step_id ?? null) as unknown as string,
      p_body: parsed.data.body,
    });
    code = error?.code ?? null;
  }
  revalidatePath('/portal');
  redirect(
    code
      ? `/portal?error=${encodeURIComponent(code === 'length' ? 'Write a comment of up to 2,000 characters.' : (MAP_MESSAGES[code] ?? 'That did not save. Please try again.'))}#maps`
      : `/portal?done=${encodeURIComponent('Thank you: your comment was added.')}#maps`,
  );
}

/** "This is how it works today": the client agrees the "as is" map. */
export async function signOffMap(mapId: string) {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('portal_map_signoff', { p_map: mapId });
  revalidatePath('/portal');
  redirect(
    error
      ? `/portal?error=${encodeURIComponent(MAP_MESSAGES[error.code] ?? 'That did not save. Please try again.')}#maps`
      : `/portal?done=${encodeURIComponent('Thank you: the map is signed off.')}#maps`,
  );
}
