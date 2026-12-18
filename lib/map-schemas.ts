/** Process map forms (step list, title, client comment, shortlist threshold). The database has matching checks. */
import { z } from 'zod';

const text = (max: number, label = 'This') =>
  z
    .string()
    .trim()
    .min(1, `${label} is needed`)
    .max(max, `${label} is too long (${max} characters at most)`);

const WASTE_KEYS = [
  'defects',
  'overproduction',
  'waiting',
  'unused_talent',
  'transport',
  'inventory',
  'motion',
  'extra_processing',
] as const;
const rating = z.coerce.number().int().min(1).max(5).nullable();
const minutes = (max: number) => z.coerce.number().int('Whole minutes only').min(0).max(max);

export const MapLaneInput = z.object({
  id: z.string().uuid().nullish(),
  name: z.string().trim().min(1, 'Every lane needs a name').max(80),
  kind: z.enum(['role', 'system']),
  hourly_cost: z.coerce.number().min(0).max(10000),
});

const WORK_TYPE_KEYS = [
  'data_entry',
  'approval',
  'reading',
  'writing',
  'searching',
  'reporting',
  'checking',
  'other',
] as const;

export const MapStepInput = z
  .object({
    id: z.string().uuid().nullish(),
    lane: z.number().int().min(0),
    kind: z.enum(['start', 'task', 'decision', 'wait', 'end']),
    name: z.string().trim().min(1, 'Every step needs a name').max(200),
    touch_minutes: minutes(100000),
    wait_minutes: minutes(1000000),
    per_month: z.coerce.number().int().min(0).max(1000000),
    value: z.enum(['adds', 'needed', 'waste']),
    waste_share: z.coerce.number().int().min(0).max(100).nullable(),
    wastes: z.array(z.enum(WASTE_KEYS)).max(8),
    systems: z.array(z.string().trim().min(1).max(80)).max(20),
    personal_data: z.boolean(),
    pain: z.string().trim().max(500).nullable(),
    hourly_cost: z.coerce.number().min(0).max(10000).nullable(),
    auto_repetitive: rating,
    auto_rules: rating,
    auto_digital: rating,
    auto_volume: rating,
    measured: z.boolean(),
    work_type: z.enum(WORK_TYPE_KEYS).nullish(),
    source_quote: z.string().max(1000).nullish(),
    branches: z
      .array(
        z.object({
          label: z.string().trim().min(1, 'Every branch needs a label').max(120),
          share: z.coerce.number().int().min(1).max(100),
          to: z.number().int().min(0),
        }),
      )
      .max(10),
  })
  .refine((s) => s.value === 'needed' || s.waste_share === null, {
    message: 'Only a “needed” step has a waste share',
  })
  .refine(
    (s) =>
      [s.auto_repetitive, s.auto_rules, s.auto_digital, s.auto_volume].every((v) => v === null) ||
      [s.auto_repetitive, s.auto_rules, s.auto_digital, s.auto_volume].every((v) => v !== null),
    { message: 'Give all four automation ratings, or none' },
  )
  .refine(
    (s) =>
      s.kind !== 'decision' ||
      (s.branches.length >= 2 && s.branches.reduce((t, b) => t + b.share, 0) === 100),
    { message: 'A decision needs two or more branches adding up to 100%' },
  )
  .refine((s) => s.kind === 'decision' || s.branches.length === 0, {
    message: 'Only decisions have branches',
  });

export const MapStepsInput = z.object({
  lanes: z.array(MapLaneInput).min(1, 'Add at least one lane').max(20),
  steps: z.array(MapStepInput).max(200),
});
export type MapStepsInput = z.infer<typeof MapStepsInput>;

export const MapTitle = z.object({ title: text(160, 'The title') });
export const MapComment = z.object({
  body: text(2000, 'The comment'),
  step_id: z.string().uuid().nullable().default(null),
});
export const ShortlistThreshold = z.object({
  map_shortlist_threshold: z.coerce.number().int().min(4).max(20),
});

// ---------------------------------------------------------------- "What to build next" (REQ-127 to REQ-147)

const halfIngots = (max: number, label: string) =>
  z.coerce
    .number()
    .min(0, `${label} can't be below 0`)
    .max(max, `${label} is too big`)
    .refine((n) => Number.isInteger(n * 2), `${label} goes in halves (for example 2.5)`);

export const BuildTypeInput = z.object({
  name: text(80, 'The name'),
  client_wording: text(400, 'The client wording'),
  work_types: z.array(z.enum(WORK_TYPE_KEYS)).max(8),
  saving_share: z.coerce
    .number()
    .int()
    .min(1, 'The saving share is 1 to 100%')
    .max(100, 'The saving share is 1 to 100%')
    .nullable(),
  base_ingots: halfIngots(500, 'Base Ingots'),
  per_step_ingots: halfIngots(100, 'Ingots per extra step'),
  per_system_ingots: halfIngots(100, 'Ingots per extra system'),
  min_score: z.coerce.number().int().min(0).max(20),
  min_systems: z.coerce.number().int().min(0).max(10),
  ai: z.boolean(),
  active: z.boolean(),
});
export const RecLimits = z
  .object({
    rec_quick_win_months: z.coerce.number().int().min(1).max(60),
    rec_bigger_build_months: z.coerce.number().int().min(1).max(120),
  })
  .refine((v) => v.rec_quick_win_months <= v.rec_bigger_build_months, {
    message: 'The quick win limit can’t be longer than the bigger build limit',
  });
export const DismissInput = z.object({ reason: text(500, 'The reason') });
export const SummaryInput = z.object({
  summary: z
    .string()
    .trim()
    .max(4000)
    .nullish()
    .transform((v) => v || undefined),
});
