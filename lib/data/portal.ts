import 'server-only';
import { cache } from 'react';
import { portalSummary, portalViewSchema, type PortalSummary } from '@/lib/portal';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate } from '@/lib/time';

/**
 * The signed-in client's portal summary, or null when they have no portal access. Everything comes
 * from public.portal_view(), which the database limits to their own company.
 */
export const loadPortal = cache(async (): Promise<PortalSummary | null> => {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc('portal_view');
  if (error) throw new Error(`Could not load the portal (${error.code})`);
  if (!data) return null;
  return portalSummary(portalViewSchema.parse(data), londonDate(new Date().toISOString()));
});
