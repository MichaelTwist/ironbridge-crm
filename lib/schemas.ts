import { z } from 'zod';
import { toInternational } from './phone';
import { londonToUtc } from './time';
import { MERGE_FIELDS, unknownMergeFields } from './campaign-email';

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
  meeting: 'Meeting',
  call: 'Call',
  task: 'Task',
  deadline: 'Deadline',
  new: 'New',
  contacted: 'Contacted',
  converted: 'Converted',
  draft: 'Draft',
  sending: 'Sending',
  sent: 'Sent',
  stopped: 'Stopped',
  queued: 'Waiting to send',
  delivered: 'Delivered',
  bounced: 'Bounced',
  complained: 'Marked as spam',
  failed: 'Failed',
  cancelled: 'Not sent',
  no_email: 'No email address',
  archived: 'Archived',
  do_not_contact: 'Do not contact',
  unsubscribed: 'Unsubscribed',
  no_consent: 'No consent recorded',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
};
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

export const programmeTaskSchema = z.object({
  name: required(200, 'Name'),
  duration_days: wholeNumber('Duration', 0, 1000),
  percent_complete: wholeNumber('Progress', 0, 100),
  start_no_earlier_than: optionalDate,
  owner_id: optionalUuid,
  notes: optional(2000),
});

/** A question for the assistant (Ask). */
export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Type a question')
    .max(2000, 'Keep the question under 2,000 characters'),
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
