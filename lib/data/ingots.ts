import 'server-only';
import { loadClientCredits } from '@/lib/data/credits';
import type { CreditSettings } from '@/lib/data/framework';
import type { ValuedEntry } from '@/lib/ingots';
import type { Usage } from '@/lib/credits';
import { supabaseServer } from '@/lib/supabase/server';
import { must } from './db';

export type ClientIngots = {
  organisationId: string;
  name: string;
  ledger: ValuedEntry[];
  usage: Usage[];
};

/** Every client that has ever bought or been given credits, with its ledger and usage. */
export async function loadAllClientIngots(settings: CreditSettings): Promise<ClientIngots[]> {
  const supabase = await supabaseServer();
  const rows = must(
    await supabase
      .from('credit_ledger')
      .select(
        'organisation_id, organisation:organisation!credit_ledger_tenant_id_organisation_id_fkey(name)',
      )
      .limit(10000),
    'credits',
  );
  const names = new Map(
    rows.map((r) => [r.organisation_id, r.organisation?.name ?? 'Unknown client']),
  );
  const clients = await Promise.all(
    [...names.keys()].map(async (id) => {
      const c = await loadClientCredits(id, settings);
      return { organisationId: id, name: names.get(id)!, ledger: c.ledger, usage: c.usage };
    }),
  );
  return clients.sort((a, b) => a.name.localeCompare(b.name));
}
