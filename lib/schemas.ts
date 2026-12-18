import { z } from 'zod';
import { toInternational } from './phone';
import { londonToUtc } from './time';
import { MERGE_FIELDS, unknownMergeFields } from './campaign-email';
import { ITEM_CHANNELS, ITEM_KINDS, ITEM_STATUSES } from './marketing-plan';

/**
 * Form shapes for every CRM record. The database enforces the same limits; these give people a
 * plain message before anything is sent. Empty form fields become null.
 */
const optional = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : typeof v === 'string' ? v.trim() : v),
    z.string().max(max, `Keep this under ${max} characters`).nullable().default(null),
  );
const required = (max: number, label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `Keep this under ${max} characters`);
const optionalUuid = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.uuid('Choose from the list').nullable(),
);
const optionalUrl = (pattern: RegExp, message: string) =>
  optional(500).refine((v) => v === null || pattern.test(v), message);
const optionalEmail = optional(254).refine(
  (v) => v === null || z.email().safeParse(v).success,
  'Enter a valid email address',
);
const optionalDate = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date')
    .nullable(),
);
const checkbox = z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean());

export const ORGANISATION_KINDS = ['client', 'prospect', 'partner', 'supplier', 'other'] as const;
export const LAWFUL_BASES = ['legitimate_interests', 'contract', 'consent'] as const;
export const ENGAGEMENT_STATUSES = ['proposed', 'active', 'on_hold', 'closed'] as const;
export const BILLING_MODES = ['fixed', 'time'] as const;
export const DIARY_KINDS = ['meeting', 'call', 'task', 'deadline'] as const;
export const ENQUIRY_STATUSES = ['new', 'contacted', 'converted', 'closed'] as const;

export const LABELS: Record<string, string> = {
  client: 'Client',
  prospect: 'Prospect',
  partner: 'Partner',
  supplier: 'Supplier',
  other: 'Other',
  legitimate_interests: 'Legitimate interests',
  contract: 'Contract',
  consent: 'Consent',
  proposed: 'Proposed',
  active: 'Active',
  on_hold: 'On hold',
  closed: 'Closed',
  fixed: 'Fixed stage weights',
  time: 'Time used',
  meeting: 'Meeting',
  call: 'Call',
  task: 'Task',
  deadline: 'Deadline',
  new: 'New',
  contacted: 'Contacted',
  converted: 'Converted',
  content: 'Content',
  campaign: 'Campaign',
  event: 'Event',
  milestone: 'Milestone',
  build: 'Build',
  website: 'Website',
  linkedin: 'LinkedIn',
  email: 'Email',
  events: 'Events',
  pr: 'PR',
  partners: 'Partners',
  print: 'Print',
  planned: 'Planned',
  in_progress: 'In progress',
  done: 'Done',
  blocked: 'Blocked',
  draft: 'Draft',
  sending: 'Sending',
  sent: 'Sent',
  stopped: 'Stopped',
  queued: 'Waiting to send',
  delivered: 'Delivered',
  bounced: 'Bounced',
  complained: 'Marked as spam',
  failed: 'Failed',
  no_email: 'No email address',
  archived: 'Archived',
  do_not_contact: 'Do not contact',
  unsubscribed: 'Unsubscribed',
  no_consent: 'No consent recorded',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
  mapped: 'Mapped',
  improving: 'Improving',
  improved: 'Improved',
  red: 'Red',
  amber: 'Amber',
  green: 'Green',
  idea: 'Idea',
  shortlisted: 'Shortlisted',
  trial: 'On trial',
  embedded: 'Embedded',
  dropped: 'Dropped',
  pending: 'Decision pending',
  embed: 'Embed',
  change: 'Change and re-run',
  stop: 'Stop',
  quote: 'Quote',
  order: 'Sales order',
  invoice: 'Invoice',
  purchase_order: 'Purchase order',
  bill: 'Supplier bill',
  received: 'Received',
  approved: 'Approved',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  accepted: 'Accepted',
  declined: 'Declined',
  issued: 'Issued',
  paid: 'Paid',
  void: 'Void',
  overdue: 'Overdue',
  company: 'Company',
  personal: 'Personally (to reclaim)',
  none: 'Not chosen yet',
  xero: 'Xero',
  quickbooks: 'QuickBooks',
};
export const PROCESS_STATUSES = ['mapped', 'improving', 'improved'] as const;
export const RAGS = ['red', 'amber', 'green'] as const;
export const OPPORTUNITY_STATUSES = [
  'idea',
  'shortlisted',
  'trial',
  'embedded',
  'dropped',
] as const;
export const TRIAL_DECISIONS = ['pending', 'embed', 'change', 'stop'] as const;
export const label = (key: string | null | undefined) => (key ? (LABELS[key] ?? key) : '');

export const organisationSchema = z.object({
  name: required(200, 'Name'),
  kind: z.enum(ORGANISATION_KINDS),
  website: optionalUrl(/^https?:\/\//, 'Start the address with https://'),
  email: optionalEmail,
  phone: optional(40),
  address: optional(500),
  postcode: optional(12),
  company_number: optional(20)
    .transform((v) => v?.toUpperCase().replace(/\s/g, '') ?? null)
    .refine(
      (v) => v === null || /^[A-Z0-9]{8}$/.test(v),
      'Companies House numbers are 8 characters',
    ),
  sector: optional(100),
  folder_url: optionalUrl(/^https:\/\//, 'Paste the full folder link (https://...)'),
});

export const contactSchema = z.object({
  first_name: required(100, 'First name'),
  last_name: required(100, 'Last name'),
  organisation_id: optionalUuid,
  job_title: optional(150),
  email: optionalEmail,
  phone: optional(40),
  mobile: optional(40),
  linkedin_url: optionalUrl(
    /^https:\/\/([a-z]+\.)?linkedin\.com\//,
    'Paste the full LinkedIn address (https://www.linkedin.com/...)',
  ),
  source: optional(150),
  lawful_basis: z.enum(LAWFUL_BASES),
  consent_note: optional(500),
  do_not_contact: checkbox,
});

export const engagementSchema = z
  .object({
    title: required(200, 'Title'),
    organisation_id: z.uuid('Choose the client'),
    lead_contact_id: optionalUuid,
    status: z.enum(ENGAGEMENT_STATUSES),
    billing_mode: z.enum(BILLING_MODES).default('fixed'),
    start_date: optionalDate,
    end_date: optionalDate,
    value_gbp: z.preprocess(
      (v) =>
        v === '' || v === undefined ? null : typeof v === 'string' ? v.replace(/[£,\s]/g, '') : v,
      z
        .string()
        .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter an amount in pounds, e.g. 8500 or 8500.00')
        .nullable(),
    ),
    summary: optional(4000),
    folder_url: optionalUrl(/^https:\/\//, 'Paste the full folder link (https://...)'),
  })
  .refine((e) => !e.start_date || !e.end_date || e.end_date >= e.start_date, {
    message: 'The end date must be on or after the start date',
    path: ['end_date'],
  });

const londonDateTime = (label: string) =>
  z.string({ error: `${label} is required` }).transform((v, ctx) => {
    const utc = londonToUtc(v);
    if (!utc) {
      ctx.addIssue({ code: 'custom', message: `Enter a valid ${label.toLowerCase()}` });
      return z.NEVER;
    }
    return utc;
  });

export const diarySchema = z
  .object({
    kind: z.enum(DIARY_KINDS),
    title: required(200, 'Title'),
    starts_at: londonDateTime('Start'),
    ends_at: z.preprocess((v) => (v === '' ? undefined : v), londonDateTime('End').optional()),
    all_day: checkbox,
    location: optional(300),
    details: optional(4000),
    organisation_id: optionalUuid,
    contact_id: optionalUuid,
    engagement_id: optionalUuid,
  })
  .transform((d) => ({ ...d, ends_at: d.ends_at ?? null }))
  .refine((d) => !d.ends_at || d.ends_at >= d.starts_at, {
    message: 'The end must be after the start',
    path: ['ends_at'],
  });

export const noteSchema = z.object({ body: required(10000, 'Note') });

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  /** What was typed, so a refused form comes back filled in rather than blank. */
  values?: Record<string, string>;
} | null;

/** FormData as a plain object of strings (the last value wins for repeated names). */
export function formObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === 'string') out[k] = v;
  return out;
}

/** A failed parse as a form state: one message per field, and a summary line. */
export function fieldErrors(error: z.ZodError, values?: Record<string, string>): FormState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    fields[key] ??= issue.message;
  }
  return {
    error: 'Check the highlighted fields.',
    fieldErrors: fields,
    ...(values ? { values } : {}),
  };
}

export const alertSettingSchema = z.object({
  alert_email: optionalEmail,
  whatsapp_number: optional(30).transform((v, ctx) => {
    if (v === null) return null;
    const number = toInternational(v);
    if (!number) {
      ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, e.g. 07700 900123' });
      return z.NEVER;
    }
    return number;
  }),
  email_on: checkbox,
  whatsapp_on: checkbox,
  report_email_on: checkbox,
  digest_email_on: checkbox,
});

const wholeNumber = (label: string, min: number, max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() : v),
    z
      .string({ error: `${label} is required` })
      .regex(/^\d+$/, `${label} must be a whole number`)
      .transform(Number)
      .refine((n) => n >= min && n <= max, `${label} must be between ${min} and ${max}`),
  );

const decimal = (label: string, min: number, max: number, places = 2) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.replace(/[£,\s]/g, '') : v),
    z
      .string({ error: `${label} is required` })
      .regex(
        new RegExp(`^-?\\d{1,9}(\\.\\d{1,${places}})?$`),
        `Enter a number for ${label.toLowerCase()}`,
      )
      .transform(Number)
      .refine((n) => n >= min && n <= max, `${label} must be between ${min} and ${max}`),
  );

export const programmeTaskSchema = z.object({
  name: required(200, 'Name'),
  duration_days: wholeNumber('Duration', 0, 1000),
  percent_complete: wholeNumber('Progress', 0, 100),
  start_no_earlier_than: optionalDate,
  owner_id: optionalUuid,
  stage_id: optionalUuid,
  credits: decimal('Credits', 0, 100000, 1).default(0),
  notes: optional(2000),
});

/** The delivery framework's name (FORGE to begin with). */
export const frameworkNameSchema = z.object({ framework_name: required(60, 'Name') });

/** A framework stage, edited in Settings. Its checklist and tasks are parsed in lib/framework.ts. */
export const frameworkStageSchema = z.object({
  name: required(40, 'Stage name'),
  summary: optional(300),
  starts_with_previous: checkbox,
});

/** The credit currency's settings (admins). */
export const creditSettingsSchema = z.object({
  credit_name: required(30, 'Name'),
  credit_value_gbp: decimal('Value', 0.01, 100000),
  credits_per_hour: decimal('Credits per hour', 0.01, 1000),
  credit_expiry_months: wholeNumber('Expiry', 1, 60),
  low_balance_percent: wholeNumber('Low-balance warning', 0, 100),
  default_credit_unit: decimal('Charging unit', 0.1, 10, 1),
});

/**
 * A client's own charging unit (admins): every charge is rounded up to a whole number of these.
 * Blank means the framework default. Matches organisation.credit_unit's check.
 */
export const clientCreditUnitSchema = z.object({
  credit_unit: z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    decimal('Charging unit', 0.1, 10, 1).nullable(),
  ),
});

/** Credits bought by a client, or a correction (admins). */
export const creditEntrySchema = z
  .object({
    kind: z.enum(['purchase', 'adjustment']),
    credits: decimal('Credits', -100000, 100000, 1),
    amount_gbp: z.preprocess(
      (v) =>
        v === '' || v === undefined ? null : typeof v === 'string' ? v.replace(/[£,\s]/g, '') : v,
      z
        .string()
        .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter an amount in pounds, e.g. 1450')
        .transform(Number)
        .nullable(),
    ),
    occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date'),
    note: optional(500),
  })
  .refine((e) => e.credits !== 0, { message: 'Enter a number other than 0', path: ['credits'] })
  .refine((e) => e.kind !== 'purchase' || e.credits > 0, {
    message: 'A purchase adds credits, so it must be more than 0',
    path: ['credits'],
  });

/** Time logged on an engagement. Duration is parsed by lib/credits.ts (parseDuration). */
export const timeEntrySchema = z.object({
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date'),
  task_id: optionalUuid,
  user_id: z.uuid('Choose who did the work'),
  note: optional(500),
  billable: checkbox,
});

/** A question for the assistant (Ask). */
export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Type a question')
    .max(2000, 'Keep the question under 2,000 characters'),
  /** The conversation it continues; empty starts a new one. */
  conversation: optionalUuid,
});

const knownMergeFields = (v: string | null) => v === null || unknownMergeFields(v).length === 0;
const mergeMessage = `Use only these merge fields: ${MERGE_FIELDS.map((f) => `{{${f}}}`).join(', ')}`;

/** A campaign draft. The database refuses changes once it has been sent. */
export const campaignSchema = z.object({
  name: required(200, 'Name'),
  subject: required(200, 'Subject').refine(knownMergeFields, mergeMessage),
  preheader: optional(200).refine(knownMergeFields, mergeMessage),
  body: required(20000, 'Message').refine(knownMergeFields, mergeMessage),
  list_id: optionalUuid,
  consent_only: checkbox,
});

export const mailingListSchema = z.object({
  name: required(120, 'Name'),
  description: optional(500),
});

const domain = optional(200)
  .transform((v) => v?.toLowerCase().replace(/^@/, '') ?? null)
  .refine(
    (v) => v === null || /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(v),
    'Enter a domain, e.g. reply.example.com',
  );

/** Who campaign email comes from and where replies go (Settings, admins). */
export const emailSettingSchema = z
  .object({
    from_name: required(100, 'Sender name').refine(
      (v) => !/[<>"\r\n]/.test(v),
      'Leave out < > and quotation marks',
    ),
    from_email: optionalEmail,
    reply_domain: domain,
    forward_replies_to: optionalEmail,
    footer_text: optional(1000),
    sending_on: checkbox,
  })
  .superRefine((s, ctx) => {
    if (!s.sending_on) return;
    const need = [
      ['from_email', 'Needed before sending is switched on'],
      ['reply_domain', 'Needed before sending is switched on'],
      ['forward_replies_to', 'Needed before sending is switched on'],
      ['footer_text', 'Needed before sending is switched on (UK law asks for company details)'],
    ] as const;
    for (const [key, message] of need)
      if (!s[key]) ctx.addIssue({ code: 'custom', message, path: [key] });
  });

/** An optional number (empty becomes null). */
const optionalDecimal = (label: string, min: number, max: number, places = 2) =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    decimal(label, min, max, places).nullable(),
  );
const optionalWhole = (label: string, min: number, max: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    wholeNumber(label, min, max).nullable(),
  );

/** A discovery session with a client. */
export const discoverySessionSchema = z.object({
  held_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date'),
  engagement_id: optionalUuid,
  notes: optional(5000),
});

/** The client registers (FORGE phase 4). */
export const clientProcessSchema = z.object({
  name: required(200, 'Name'),
  owner_name: optional(120),
  description: optional(5000),
  hours_per_month: optionalDecimal('Hours a month', 0, 100000, 1),
  cost_per_hour_gbp: optionalDecimal('Cost an hour', 0, 10000),
  waste_percent: optionalWhole('Waste', 0, 100),
  status: z.enum(PROCESS_STATUSES).default('mapped'),
  document_url: optionalUrl(/^https:\/\//, 'Paste the full link (https://...)'),
  engagement_id: optionalUuid,
});
export const complianceItemSchema = z.object({
  title: required(200, 'Finding'),
  area: optional(80),
  rag: z.enum(RAGS).default('amber'),
  due_on: optionalDate,
  owner_name: optional(120),
  note: optional(2000),
  engagement_id: optionalUuid,
});
export const opportunitySchema = z.object({
  title: required(200, 'Idea'),
  description: optional(5000),
  process_id: optionalUuid,
  value_gbp_year: optionalDecimal('Value per year', 0, 100000000),
  effort: optionalWhole('Effort', 1, 5),
  risk: optionalWhole('Risk', 1, 5),
  status: z.enum(OPPORTUNITY_STATUSES).default('idea'),
  engagement_id: optionalUuid,
});
export const trialResultSchema = z.object({
  title: required(200, 'Trial'),
  opportunity_id: optionalUuid,
  measured_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date'),
  hours_saved_month: optionalDecimal('Hours saved a month', -100000, 100000, 1),
  gbp_saved_month: optionalDecimal('Pounds saved a month', -10000000, 10000000),
  decision: z.enum(TRIAL_DECISIONS).default('pending'),
  note: optional(2000),
});

/** A marketing plan. */
export const marketingPlanSchema = z
  .object({
    name: required(200, 'Name'),
    summary: optional(4000),
    starts_on: optionalDate,
    ends_on: optionalDate,
  })
  .refine((p) => !p.starts_on || !p.ends_on || p.ends_on >= p.starts_on, {
    message: 'The end must be on or after the start',
    path: ['ends_on'],
  });

/** An activity or build task in a marketing plan. */
export const marketingItemSchema = z
  .object({
    ref: z
      .string({ error: 'Ref is required' })
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/, 'Letters, numbers, dots or dashes, e.g. MKT-050'),
    workstream: optional(60),
    title: required(200, 'Title'),
    kind: z.enum(ITEM_KINDS),
    channel: z.preprocess((v) => (v === '' ? null : v), z.enum(ITEM_CHANNELS).nullable()),
    start_on: optionalDate,
    due_on: optionalDate,
    owner_id: optionalUuid,
    status: z.enum(ITEM_STATUSES),
    notes: optional(2000),
    link_url: optionalUrl(/^https:\/\//, 'Paste the full link (https://...)'),
    campaign_id: optionalUuid,
  })
  .refine((i) => !i.start_on || !i.due_on || i.due_on >= i.start_on, {
    message: 'The due date must be on or after the start',
    path: ['due_on'],
  });

// ------------------------------------------------------------------------------------ books

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date');
const pounds = (label: string, min: number, max: number) => decimal(label, min, max, 2);

/** A quote or invoice's heading details. Lines are added on the document page. */
export const salesDocumentSchema = z.object({
  kind: z.enum(['quote', 'order', 'invoice', 'purchase_order', 'bill']),
  organisation_id: z.uuid('Choose the client or supplier'),
  contact_id: optionalUuid,
  engagement_id: optionalUuid,
  title: optional(120),
  issue_date: optionalDate,
  due_date: optionalDate,
  valid_until: optionalDate,
  follow_up_on: optionalDate,
  customer_reference: optional(60),
  notes: optional(2000),
});

export const salesLineSchema = z.object({
  description: required(500, 'Description'),
  /** Purchase orders and bills only: the expense category (the accounting account). */
  category_id: optionalUuid.default(null),
  /** Quotes, orders and invoices: the service code the line was filled from, if any. */
  service_item_id: optionalUuid.default(null),
  quantity: decimal('Quantity', 0.01, 100000),
  unit_price: pounds('Price', -1000000, 1000000),
  vat_code: z.enum(['standard', 'reduced', 'zero', 'exempt', 'none']).default('none'),
});

/** A service code on the price list, e.g. DR (day rate) or FORGE (framework delivery). */
export const serviceItemSchema = z.object({
  code: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
    z
      .string()
      .regex(
        /^[A-Z0-9][A-Z0-9-]{0,19}$/,
        'Use up to 20 capital letters, numbers or dashes, e.g. DR or FORGE',
      ),
  ),
  name: required(120, 'Name'),
  description: optional(500),
  unit: optional(20),
  unit_price: pounds('Price', 0, 1000000),
  vat_code: z.enum(['standard', 'reduced', 'zero', 'exempt', 'none']).default('standard'),
  archived: checkbox,
});

/** A prepaid credit pack added to an invoice: the number of credits. */
export const creditPackSchema = z.object({
  credits: wholeNumber('Credits', 1, 100000),
  vat_code: z.enum(['standard', 'reduced', 'zero', 'exempt', 'none']).default('none'),
});

export const issueInvoiceSchema = z.object({ issue_date: isoDate });
export const paidInvoiceSchema = z.object({ paid_on: isoDate });
export const voidInvoiceSchema = z.object({ void_reason: required(300, 'Reason') });

export const PAID_BY = ['company', 'personal'] as const;

export const expenseSchema = z
  .object({
    spent_on: isoDate,
    supplier: required(120, 'Supplier'),
    description: required(300, 'What it was for'),
    category_id: z.uuid('Choose a category'),
    net: pounds('Amount', 0, 1000000),
    vat: z.preprocess((v) => (v === '' || v === undefined ? '0' : v), pounds('VAT', 0, 1000000)),
    paid_by: z.enum(PAID_BY).default('company'),
    engagement_id: optionalUuid,
    rechargeable: checkbox,
    receipt_url: optionalUrl(/^https:\/\//, 'Paste a link starting https://'),
  })
  .refine((e) => e.vat <= e.net, { message: "VAT can't be more than the amount", path: ['vat'] })
  .refine((e) => !e.rechargeable || e.engagement_id !== null, {
    message: 'Choose the engagement to recharge',
    path: ['engagement_id'],
  });

const optionalPattern = (max: number, pattern: RegExp, message: string, tidy = (v: string) => v) =>
  optional(max)
    .transform((v) => (v === null ? null : tidy(v)))
    .refine((v) => v === null || pattern.test(v), message);

export const booksSettingSchema = z
  .object({
    legal_name: required(120, 'Company name'),
    address: optional(400),
    company_number: optionalPattern(20, /^[A-Z0-9]{8}$/, 'A company number is 8 characters', (v) =>
      v.toUpperCase().replace(/\s/g, ''),
    ),
    email: optionalEmail,
    vat_registered: checkbox,
    vat_number: optionalPattern(
      20,
      /^GB[0-9]{9}([0-9]{3})?$/,
      'Enter the VAT number, e.g. GB123456789',
      (v) => v.toUpperCase().replace(/\s/g, ''),
    ),
    payment_terms_days: wholeNumber('Payment terms', 0, 120),
    quote_valid_days: wholeNumber('Quotes valid for', 1, 365),
    bank_name: optional(80),
    bank_account_name: optional(120),
    bank_sort_code: optionalPattern(
      12,
      /^[0-9]{2}-[0-9]{2}-[0-9]{2}$/,
      'Enter the sort code, e.g. 12-34-56',
      (v) => v.replace(/\D/g, '').replace(/^(\d{2})(\d{2})(\d{2})$/, '$1-$2-$3'),
    ),
    bank_account_number: optionalPattern(12, /^[0-9]{8}$/, 'An account number is 8 digits', (v) =>
      v.replace(/\s/g, ''),
    ),
    invoice_note: optional(600),
    accounting_system: z.enum(['none', 'xero', 'quickbooks']),
    sales_account_code: required(100, 'Where invoiced work goes'),
    credits_account_code: required(100, 'Where Ingot packs go'),
  })
  .refine((s) => !s.vat_registered || s.vat_number !== null, {
    message: 'Add the VAT number to turn VAT on',
    path: ['vat_number'],
  });

/** A deal on the sales pipeline (CRM). Won and lost are set by their own buttons, not this form. */
export const dealSchema = z.object({
  title: required(120, 'Title'),
  organisation_id: z.uuid('Choose the company'),
  contact_id: optionalUuid,
  owner_id: optionalUuid,
  stage: z.enum(['lead', 'qualified', 'proposal', 'negotiation']),
  value_gbp: z.preprocess(
    (v) =>
      v === '' || v === undefined ? '0' : typeof v === 'string' ? v.replace(/[£,\s]/g, '') : v,
    z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, 'Enter an amount in pounds, e.g. 4650'),
  ),
  probability: z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.coerce
      .number({ error: 'Enter a percentage from 0 to 100' })
      .int('Enter a whole percentage')
      .min(0, 'Enter a percentage from 0 to 100')
      .max(100, 'Enter a percentage from 0 to 100')
      .nullable(),
  ),
  expected_close: optionalDate,
  next_step: optional(200),
  next_step_on: optionalDate,
  notes: optional(2000),
});

export const lostDealSchema = z.object({
  lost_reason: required(300, 'Reason'),
});

/** A client signing off (or withdrawing) a stage gate in the portal. */
export const gateSignoffSchema = z.object({
  engagement_id: z.string().uuid(),
  stage_id: z.string().uuid(),
  signed_name: z.string().trim().min(1, 'Type your name to sign').max(120),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});
