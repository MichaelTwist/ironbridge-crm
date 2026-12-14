'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';

/** Gives a client contact access to the portal. Admins only; the database checks the same. */
export async function grantPortalAccess(formData: FormData) {
  const session = await requireSession();
  if (session.role !== 'admin') throw new Error('Only an admin can give portal access.');
  const organisationId = formData.get('organisation_id');
  const contactId = formData.get('contact_id');
  if (!isUuid(organisationId) || !isUuid(contactId)) throw new Error('Choose a contact.');
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('portal_access')
    // The database copies the company and email from the contact.
    .insert({
      tenant_id: session.tenantId,
      contact_id: contactId,
      organisation_id: organisationId,
      email: '',
    });
  const result =
    error?.code === '23505'
      ? 'taken'
      : error?.code === '23514'
        ? 'noemail'
        : error
          ? 'failed'
          : 'granted';
  revalidatePath(`/organisations/${organisationId}/summary`);
  redirect(`/organisations/${organisationId}/summary?portal=${result}`);
}

/** Takes portal access away at once. The record stays, marked revoked. */
export async function revokePortalAccess(formData: FormData) {
  const session = await requireSession();
  if (session.role !== 'admin') throw new Error('Only an admin can remove portal access.');
  const organisationId = formData.get('organisation_id');
  const id = formData.get('id');
  if (!isUuid(organisationId) || !isUuid(id)) throw new Error('That access no longer exists.');
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('portal_access')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .is('revoked_at', null);
  revalidatePath(`/organisations/${organisationId}/summary`);
  redirect(`/organisations/${organisationId}/summary?portal=${error ? 'failed' : 'revoked'}`);
}
