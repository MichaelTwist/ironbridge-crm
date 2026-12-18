import { z } from 'zod';
import {
  creditBalance,
  engagementUsage,
  taskStartedOn,
  type Balance,
  type Usage,
} from '@/lib/credits';
import { bridgeScore, processWasteGbpYear, type BridgeScore } from '@/lib/discovery';
import { stageStatus, type StageStatus } from '@/lib/framework';
import { weightedPercent } from '@/lib/programme';

const num = z.union([z.number(), z.string()]).transform(Number);
const optNum = z
  .union([z.number(), z.string(), z.null()])
  .transform((v) => (v === null ? null : Number(v)));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The shape public.portal_view() returns (only what a client may see). */
export const portalViewSchema = z.object({
  organisation: z.object({ name: z.string() }),
  first_name: z.string().nullable(),
  framework: z
    .object({
      name: z.string(),
      credits_per_hour: num,
      low_balance_percent: num,
      credit_unit: num.optional(),
    })
    .nullable(),
  stages: z.array(z.object({ id: z.string(), position: z.number(), name: z.string() })),
  gate_items: z.array(z.object({ id: z.string(), stage_id: z.string() })),
  engagements: z.array(
    z.object({
      id: z.string(),
      ref: z.string(),
      title: z.string(),
      status: z.string(),
      billing_mode: z.string(),
    }),
  ),
  tasks: z.array(
    z.object({
      id: z.string(),
      engagement_id: z.string(),
      stage_id: z.string().nullable(),
      name: z.string(),
      duration_days: z.number(),
      percent_complete: z.number(),
      credits: num,
      completed_on: date.nullable(),
    }),
  ),
  checks: z.array(z.object({ engagement_id: z.string(), gate_item_id: z.string() })),
  time: z.array(
    z.object({
      engagement_id: z.string(),
      task_id: z.string().nullable(),
      work_date: date,
      minutes: z.number(),
      billable: z.boolean(),
    }),
  ),
  ledger: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['purchase', 'adjustment']),
      credits: num,
      occurred_on: date,
      expires_on: date.nullable(),
    }),
  ),
  sessions: z.array(
    z.object({
      id: z.string(),
      held_on: date,
      answers: z.array(z.object({ category: z.string(), score: z.number().nullable() })),
    }),
  ),
  processes: z.array(
    z.object({
      hours_per_month: optNum,
      cost_per_hour_gbp: optNum,
      waste_percent: optNum,
      map_waste_gbp_year: optNum.optional(),
      map_saving_gbp_year: optNum.optional(),
      map_saving_hours_month: optNum.optional(),
    }),
  ),
  compliance: z.array(z.object({ rag: z.enum(['red', 'amber', 'green']) })),
  trials: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      hours_saved_month: optNum,
      gbp_saved_month: optNum,
    }),
  ),
  signoffs: z.array(
    z.object({
      engagement_id: z.string(),
      stage_id: z.string(),
      kind: z.enum(['sign', 'withdraw']),
      signed_name: z.string(),
      created_at: z.string(),
    }),
  ),
});
export type PortalView = z.infer<typeof portalViewSchema>;

export type PortalStage = {
  id: string;
  name: string;
  status: StageStatus;
  /** The client's sign-off, if it stands. */
  signedOff: { by: string; at: string } | null;
  /** Every checklist item is ticked and it isn't signed off yet. */
  canSign: boolean;
};

export type PortalSummary = {
  organisation: string;
  firstName: string | null;
  frameworkName: string;
  perHour: number;
  balance: Balance;
  engagements: {
    id: string;
    title: string;
    status: string;
    percent: number;
    stages: PortalStage[];
  }[];
  score: {
    latest: BridgeScore & { held_on: string };
    first: (BridgeScore & { held_on: string }) | null;
  } | null;
  wasteGbpYear: number;
  savedGbpMonth: number;
  savedHoursMonth: number;
  /** Of the savings, what published "to be" process maps show, per year. */
  mapSavingGbpYear: number;
  improvements: { id: string; title: string; hours: number | null; gbp: number | null }[];
  compliance: { red: number; amber: number; green: number };
};

/** Turns the portal rows into what the portal page shows. Pure, so it is tested without a database. */
export function portalSummary(v: PortalView, today: string): PortalSummary {
  const perHour = v.framework?.credits_per_hour ?? 1;
  const firstTime = new Map<string, string>();
  for (const t of v.time)
    if (t.task_id && (!firstTime.has(t.task_id) || t.work_date < firstTime.get(t.task_id)!))
      firstTime.set(t.task_id, t.work_date);
  const usage: Usage[] = v.engagements.flatMap((e) =>
    engagementUsage({
      engagementId: e.id,
      ref: e.ref,
      mode: e.billing_mode === 'time' ? 'time' : 'fixed',
      perHour,
      unit: v.framework?.credit_unit ?? 1,
      tasks: v.tasks
        .filter((t) => t.engagement_id === e.id)
        .map((t) => ({
          name: t.name,
          credits: t.credits,
          startedOn: taskStartedOn(t, firstTime.get(t.id) ?? null, today),
        })),
      time: v.time.filter((t) => t.engagement_id === e.id),
    }),
  );
  const balance = creditBalance(v.ledger, usage, today, v.framework?.low_balance_percent ?? 25);

  const stages = [...v.stages].sort((a, b) => a.position - b.position);
  const engagements = v.engagements.map((e) => {
    const tasks = v.tasks.filter((t) => t.engagement_id === e.id);
    const ticked = new Set(
      v.checks.filter((c) => c.engagement_id === e.id).map((c) => c.gate_item_id),
    );
    return {
      id: e.id,
      title: e.title,
      status: e.status,
      percent: weightedPercent(
        tasks.map((t) => ({ durationDays: t.duration_days, percent: t.percent_complete })),
      ),
      stages: stages.map((s) => {
        const items = v.gate_items.filter((g) => g.stage_id === s.id);
        const status = stageStatus({
          gateItems: items.length,
          ticked: items.filter((g) => ticked.has(g.id)).length,
          taskPercents: tasks.filter((t) => t.stage_id === s.id).map((t) => t.percent_complete),
        });
        const last = v.signoffs
          .filter((x) => x.engagement_id === e.id && x.stage_id === s.id)
          .at(-1);
        const signedOff =
          last?.kind === 'sign' ? { by: last.signed_name, at: last.created_at } : null;
        return {
          id: s.id,
          name: s.name,
          status,
          signedOff,
          canSign: status === 'gate_passed' && !signedOff,
        };
      }),
    };
  });

  const scored = v.sessions.map((s) => ({ ...bridgeScore(s.answers), held_on: s.held_on }));
  const latest = scored[0];
  const first = scored.length > 1 ? scored.at(-1)! : null;
  const rag = (r: 'red' | 'amber' | 'green') => v.compliance.filter((c) => c.rag === r).length;

  return {
    organisation: v.organisation.name,
    firstName: v.first_name,
    frameworkName: v.framework?.name ?? 'FORGE',
    perHour,
    balance,
    engagements,
    score: latest ? { latest, first } : null,
    wasteGbpYear: v.processes.reduce((s, p) => s + (processWasteGbpYear(p) ?? 0), 0),
    // Embedded trials, plus the saving each published "to be" process map shows (a year ÷ 12).
    savedGbpMonth:
      v.trials.reduce((s, t) => s + (t.gbp_saved_month ?? 0), 0) +
      v.processes.reduce((s, p) => s + (p.map_saving_gbp_year ?? 0), 0) / 12,
    savedHoursMonth:
      v.trials.reduce((s, t) => s + (t.hours_saved_month ?? 0), 0) +
      v.processes.reduce((s, p) => s + (p.map_saving_hours_month ?? 0), 0),
    mapSavingGbpYear: v.processes.reduce((s, p) => s + (p.map_saving_gbp_year ?? 0), 0),
    improvements: v.trials.map((t) => ({
      id: t.id,
      title: t.title,
      hours: t.hours_saved_month,
      gbp: t.gbp_saved_month,
    })),
    compliance: { red: rag('red'), amber: rag('amber'), green: rag('green') },
  };
}
