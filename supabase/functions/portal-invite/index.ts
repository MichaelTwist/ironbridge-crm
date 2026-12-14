// portal-invite: creates the sign-in for a client who has been given portal access.
//
// Called only by the database trigger app.request_portal_account, with a shared secret header. It
// runs server-side with the service role (never in the web app) because only the service role can
// create a sign-in. It creates nothing but an email sign-in with no tenant and no role, so the
// person can see nothing in HQ: what they see comes only from public.portal_view().
//
// The trigger sends the Vault secret 'portal_invite_secret' in the x-portal-secret header; this
// function asks the database whether it matches. Deploy with JWT verification off.
// No email is sent: Mike tells the client where to sign in (the portal address shown in HQ).

import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const sent = req.headers.get('x-portal-secret') ?? '';
  const { data: allowed } = sent
    ? await db.rpc('check_portal_invite_secret', { p_secret: sent })
    : { data: false };
  if (allowed !== true) return new Response('forbidden', { status: 403 });
  let id: unknown;
  try {
    id = (await req.json())?.portal_access_id;
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
    return new Response('bad request', { status: 400 });
  }

  const { data: access, error } = await db
    .from('portal_access')
    .select('id, email, revoked_at, account_ready_at')
    .eq('id', id)
    .maybeSingle();
  if (error || !access) return new Response('not found', { status: 404 });
  if (access.revoked_at) return new Response('revoked', { status: 409 });
  if (access.account_ready_at) return new Response('ok');

  // Create the sign-in (email already confirmed: HQ staff took the address from the contact).
  // If a sign-in already exists for this email, that is fine: it is used as it is.
  const { error: createError } = await db.auth.admin.createUser({
    email: access.email,
    email_confirm: true,
  });
  if (createError && !/already|exists|registered/i.test(createError.message)) {
    console.error('portal-invite: could not create the sign-in', createError.status);
    return new Response('could not create the sign-in', { status: 502 });
  }
  const { error: readyError } = await db
    .from('portal_access')
    .update({ account_ready_at: new Date().toISOString() })
    .eq('id', id);
  if (readyError) return new Response('could not mark ready', { status: 500 });
  return new Response('ok');
});
