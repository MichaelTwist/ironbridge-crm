import 'server-only';
import {
  creditBalance,
  engagementUsage,
  roundToUnit,
  taskStartedOn,
  type Balance,
  type LedgerEntry,
  type Usage,
} from '@/lib/credits';
import { must } from '@/lib/data/db';
import type { CreditSettings } from '@/lib/data/framework';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate } from '@/lib/time';

export type LedgerRow = LedgerEntry & {
  amount_gbp: number | null;
  engagement_id: string | null;
  created_at: string;
  created_by: string | null;
};

export type ClientCredits = {
  balance: Balance;
  /** The charging unit in use for this client, and whether it is the client's own. */
  unit: number;
  ownUnit: boolean;
  ledger: LedgerRow[];
  usage: Usage[];
  /** Per engagement: credits allocated (fixed) or used (time) and drawn so far. */
  engagements: {
    id: string;
    ref: string;
    title: string;
    mode: 'fixed' | 'time';
    allocated: number;
    drawn: number;
  }[];
};

const num = (v: number | string | null) => (v === null ? 0 : Number(v));

/** A client's credit position: purchases, what their engagements have drawn, and the balance. */
export async function loadClientCredits(
  organisationId: string,
  settings: CreditSettings,
): Promise<ClientCredits> {
  const supabase = await supabaseServer();
  const today = londonDate(new Date().toISOString());
  const [ledgerRes, engRes, orgRes] = await Promise.all([
    supabase
      .from('credit_ledger')
      .select(
        'id, kind, credits, amount_gbp, occurred_on, expires_on, note, engagement_id, created_at, created_by',
      )
      .eq('organisation_id', organisationId)
      .order('occurred_on')
      .order('created_at'),
    supabase
      .from('engagement')
      .select('id, ref, title, billing_mode')
      .eq('organisation_id', organisationId)
      .order('ref'),
    supabase.from('organisation').select('credit_unit').eq('id', organisationId).maybeSingle(),
  ]);
  const clientUnit = must(orgRes, 'client')?.credit_unit ?? null;
  const unit = clientUnit === null ? settings.default_credit_unit : num(clientUnit);
  const ledger = must(ledgerRes, 'credits').map((r) => ({
    ...r,
    kind: r.kind as LedgerEntry['kind'],
    credits: num(r.credits),
    amount_gbp: r.amount_gbp === null ? null : num(r.amount_gbp),
  }));
  const engagements = must(engRes, 'engagements');
  const ids = engagements.map((e) => e.id);
  const [taskRes, timeRes] = ids.length
    ? await Promise.all([
        supabase
          .from('programme_task')
          .select('id, engagement_id, name, credits, percent_complete, completed_on')
          .in('engagement_id', ids),
        supabase
          .from('time_entry')
          .select('engagement_id, task_id, work_date, minutes, billable')
          .in('engagement_id', ids),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  const tasks = must(taskRes, 'programme');
  const time = must(timeRes, 'time');
  const firstTime = new Map<string, string>();
  for (const t of time)
    if (t.task_id && (!firstTime.has(t.task_id) || t.work_date < firstTime.get(t.task_id)!))
      firstTime.set(t.task_id, t.work_date);

  const usage: Usage[] = [];
  const perEngagement = engagements.map((e) => {
    const mode = e.billing_mode as 'fixed' | 'time';
    const own = tasks.filter((t) => t.engagement_id === e.id);
    const u = engagementUsage({
      engagementId: e.id,
      ref: e.ref,
      mode,
      perHour: settings.credits_per_hour,
      unit,
      tasks: own.map((t) => ({
        name: t.name,
        credits: num(t.credits),
        startedOn: taskStartedOn(t, firstTime.get(t.id) ?? null, today),
      })),
      time: time.filter((t) => t.engagement_id === e.id),
    });
    usage.push(...u);
    const drawn = u.reduce((s, x) => s + x.credits, 0);
    return {
      id: e.id,
      ref: e.ref,
      title: e.title,
      mode,
      allocated:
        mode === 'fixed' ? own.reduce((s, t) => s + roundToUnit(num(t.credits), unit), 0) : drawn,
      drawn,
    };
  });

  return {
    balance: creditBalance(ledger, usage, today, settings.low_balance_percent),
    unit,
    ownUnit: clientUnit !== null,
    ledger,
    usage,
    engagements: perEngagement,
  };
}
