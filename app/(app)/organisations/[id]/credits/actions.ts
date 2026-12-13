'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { expiryDate } from '@/lib/credits';
import { dbErrorState, isUuid } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { creditEntrySchema, fieldErrors, formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

/** Records credits bought by a client, or a correction. Admins only (the database enforces it). */
export async function addCreditEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const organisationId = raw.organisation_id;
  if (!isUuid(organisationId)) return { error: 'That organisation no longer exists.' };
  if (session.role !== 'admin')
    return { error: 'Only an admin can add or correct credits.', values: raw };
  const parsed = creditEntrySchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const { credits: settings } = await loadFramework();
  const e = parsed.data;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('credit_ledger').insert({
    ...e,
    tenant_id: session.tenantId,
    organisation_id: organisationId,
    expires_on:
      e.kind === 'purchase' ? expiryDate(e.occurred_on, settings.credit_expiry_months) : null,
  });
  if (error) return { ...dbErrorState(error, 'credits'), values: raw };
  revalidatePath(`/organisations/${organisationId}`, 'layout');
  redirect(`/organisations/${organisationId}/credits?saved=${e.kind}`);
}
