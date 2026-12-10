import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { supabaseServer } from '@/lib/supabase/server';

export type Role = 'admin' | 'member' | 'viewer';
export type Session = {
  userId: string;
  tenantId: string;
  role: Role | null;
  canWrite: boolean;
  displayName: string;
};

/**
 * The signed-in user after two-factor sign-in, or null. Cached per request. The database applies
 * the same rules whatever this says: it is for showing the right buttons, not for security.
 */
export const currentSession = cache(async (): Promise<Session | null> => {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims || claims.claims.aal !== 'aal2') return null;
  const { data, error } = await supabase.rpc('my_access');
  if (error) throw new Error(`Could not read your access (${error.code})`);
  const row = data?.[0];
  if (!row?.tenant_id) return null;
  const { data: me } = await supabase
    .from('app_user')
    .select('display_name')
    .eq('id', row.user_id)
    .maybeSingle();
  const role = (row.role as Role | null) ?? null;
  return {
    userId: row.user_id,
    tenantId: row.tenant_id,
    role,
    canWrite: role === 'admin' || role === 'member',
    displayName: me?.display_name ?? 'Signed in',
  };
});

/**
 * Every page and server action under the app calls this itself: Next.js doesn't re-run a shared
 * layout on every navigation, so the layout alone isn't a gate.
 */
export async function requireSession(returnTo?: string): Promise<Session> {
  const session = await currentSession();
  if (session) return session;
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const next = returnTo ? `?next=${encodeURIComponent(returnTo)}` : '';
  if (data && data.claims.aal !== 'aal2') redirect(`/mfa${next}`);
  redirect(`/sign-in${next}`);
}

/** For server actions that change data: a viewer gets a plain refusal before the database's. */
export async function requireWriter(): Promise<Session> {
  const session = await requireSession();
  if (!session.canWrite) throw new Error('Your role can view records but not change them.');
  return session;
}

/** Where the signed-in user belongs: home, the two-factor step, or sign-in. */
export async function homePath(): Promise<string> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (!data) return '/sign-in';
  if (data.claims.aal !== 'aal2') return '/mfa';
  return (await currentSession()) ? '/home' : '/sign-in';
}
