import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { Database } from '@/lib/database.types';
import {
  assertOnlyPublicKeys,
  SESSION_COOKIE_OPTIONS,
  supabasePublishableKey,
  supabaseUrl,
} from './config';

assertOnlyPublicKeys();

/**
 * The only Supabase client in the web app with a session: server-side, acting as the signed-in
 * user through their session cookies, so row-level security applies. There is no browser client
 * and no service-role key in this app (docs/02 §3).
 */
export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only. The proxy refreshes
          // the session on every request, so this is safe to ignore.
        }
      },
    },
  });
}

/**
 * A client with no session and no cookies, used only to send the sign-in email. Sending it
 * through the cookie client would leave PKCE code-verifier cookies behind, which our link and
 * code flows don't use.
 */
export function supabaseNoSession() {
  return createClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'implicit',
    },
  });
}
