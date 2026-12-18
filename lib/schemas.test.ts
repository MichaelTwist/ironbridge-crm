import { describe, expect, it } from 'vitest';
import {
  dealSchema,
  serviceItemSchema,
  alertSettingSchema,
  contactSchema,
  diarySchema,
  engagementSchema,
  fieldErrors,
  organisationSchema,
} from './schemas';

const ORG = '20000000-0000-4000-8000-000000000001';

describe('organisationSchema', () => {
  it('turns empty fields into null and tidies the company number', () => {
    const r = organisationSchema.parse({
      name: ' Acme ',
      kind: 'client',
      website: '',
      company_number: '12 345 678',
    });
    expect(r).toMatchObject({
      name: 'Acme',
      website: null,
      company_number: '12345678',
      email: null,
    });
  });
  it('rejects a website without a scheme and a bad company number', () => {
    const r = organisationSchema.safeParse({
      name: 'A',
      kind: 'client',
      website: 'acme.com',
      company_number: '123',
    });
    expect(r.success).toBe(false);
    const errs = fieldErrors(r.error!)!.fieldErrors!;
    expect(Object.keys(errs).sort()).toEqual(['company_number', 'website']);
  });
  it('needs a name and a known kind', () => {
    expect(organisationSchema.safeParse({ name: '  ', kind: 'client' }).success).toBe(false);
    expect(organisationSchema.safeParse({ name: 'A', kind: 'friend' }).success).toBe(false);
  });
});

describe('contactSchema', () => {
  const base = { first_name: 'Priya', last_name: 'Hartley', lawful_basis: 'contract' };
  it('accepts a minimal contact, with do-not-contact off', () => {
    const r = contactSchema.parse(base);
    expect(r.do_not_contact).toBe(false);
    expect(r.organisation_id).toBeNull();
  });
  it('reads the do-not-contact checkbox', () => {
    expect(contactSchema.parse({ ...base, do_not_contact: 'on' }).do_not_contact).toBe(true);
  });
  it('checks email and LinkedIn addresses', () => {
    expect(contactSchema.safeParse({ ...base, email: 'not-an-email' }).success).toBe(false);
    expect(
      contactSchema.safeParse({ ...base, linkedin_url: 'https://evil.example/in/x' }).success,
    ).toBe(false);
    expect(
      contactSchema.safeParse({ ...base, linkedin_url: 'https://www.linkedin.com/in/x' }).success,
    ).toBe(true);
  });
  it('rejects an organisation id that is not a uuid', () => {
    expect(contactSchema.safeParse({ ...base, organisation_id: '1 or 1=1' }).success).toBe(false);
  });
});

describe('engagementSchema', () => {
  const base = { title: 'Review', organisation_id: ORG, status: 'active' };
  it('reads pounds with £ and commas', () => {
    expect(engagementSchema.parse({ ...base, value_gbp: '£8,500.50' }).value_gbp).toBe('8500.50');
  });
  it('refuses an end date before the start', () => {
    const r = engagementSchema.safeParse({
      ...base,
      start_date: '2026-12-10',
      end_date: '2026-12-01',
    });
    expect(r.success).toBe(false);
  });
  it('needs a client', () => {
    expect(engagementSchema.safeParse({ ...base, organisation_id: '' }).success).toBe(false);
  });
});

describe('diarySchema', () => {
  it('stores London times as UTC', () => {
    const r = diarySchema.parse({
      kind: 'meeting',
      title: 'Workshop',
      starts_at: '2026-07-01T10:00',
      ends_at: '2026-07-01T12:00',
    });
    expect(r.starts_at).toBe('2026-07-01T09:00:00.000Z');
    expect(r.ends_at).toBe('2026-07-01T11:00:00.000Z');
  });
  it('allows no end time', () => {
    expect(
      diarySchema.parse({ kind: 'task', title: 'Send', starts_at: '2026-12-10T09:00', ends_at: '' })
        .ends_at,
    ).toBeNull();
  });
  it('refuses an end before the start, and an impossible date', () => {
    expect(
      diarySchema.safeParse({
        kind: 'call',
        title: 'x',
        starts_at: '2026-12-10T10:00',
        ends_at: '2026-12-10T09:00',
      }).success,
    ).toBe(false);
    expect(
      diarySchema.safeParse({ kind: 'call', title: 'x', starts_at: '2026-02-30T10:00' }).success,
    ).toBe(false);
  });
});

describe('alertSettingSchema', () => {
  it('turns a UK mobile into international form', () => {
    const r = alertSettingSchema.parse({ whatsapp_number: '07700 900123', alert_email: '' });
    expect(r.whatsapp_number).toBe('+447700900123');
    expect(r.alert_email).toBeNull();
    expect(r.email_on).toBe(false);
  });

  it('refuses a number it cannot read', () => {
    expect(alertSettingSchema.safeParse({ whatsapp_number: 'not a number' }).success).toBe(false);
  });
});

describe('campaignSchema', () => {
  it('accepts a draft and refuses unknown merge fields', async () => {
    const { campaignSchema } = await import('./schemas');
    expect(
      campaignSchema.safeParse({ name: 'N', subject: 'Hi {{first_name}}', body: 'B', list_id: '' })
        .success,
    ).toBe(true);
    const bad = campaignSchema.safeParse({ name: 'N', subject: 'Hi {{nick}}', body: 'B' });
    expect(bad.success).toBe(false);
  });
});

describe('emailSettingSchema', () => {
  it('needs the sender, reply domain, forwarding address and footer before sending is on', async () => {
    const { emailSettingSchema } = await import('./schemas');
    const off = emailSettingSchema.safeParse({ from_name: 'IronBridge Applied Solutions' });
    expect(off.success).toBe(true);
    const on = emailSettingSchema.safeParse({ from_name: 'IronBridge', sending_on: 'on' });
    expect(on.success).toBe(false);
    const full = emailSettingSchema.parse({
      from_name: 'IronBridge',
      from_email: 'hello@example.com',
      reply_domain: '@Reply.Example.com',
      forward_replies_to: 'inbox@example.com',
      footer_text: 'Example Ltd',
      sending_on: 'on',
    });
    expect(full.reply_domain).toBe('reply.example.com');
  });
});

describe('dealSchema', () => {
  const base = {
    title: 'Discovery',
    organisation_id: '5a3b1e00-0000-4000-8000-000000000001',
    stage: 'lead',
  };
  it('accepts pounds with symbols and leaves chance blank for the stage default', () => {
    const r = dealSchema.parse({ ...base, value_gbp: '£4,650', probability: '' });
    expect(r.value_gbp).toBe('4650');
    expect(r.probability).toBeNull();
  });
  it('refuses a chance over 100 and a closed stage', () => {
    expect(dealSchema.safeParse({ ...base, probability: '120' }).success).toBe(false);
    expect(dealSchema.safeParse({ ...base, stage: 'won' }).success).toBe(false);
  });
});

describe('serviceItemSchema', () => {
  it('upper-cases a code and reads a price', () => {
    const r = serviceItemSchema.parse({ code: ' dr ', name: 'Day rate', unit_price: '£750' });
    expect(r.code).toBe('DR');
    expect(r.unit_price).toBe(750);
    expect(r.vat_code).toBe('standard');
    expect(r.archived).toBe(false);
  });
  it('refuses spaces in a code and a negative price', () => {
    expect(
      serviceItemSchema.safeParse({ code: 'DAY RATE', name: 'x', unit_price: '1' }).success,
    ).toBe(false);
    expect(serviceItemSchema.safeParse({ code: 'DR', name: 'x', unit_price: '-1' }).success).toBe(
      false,
    );
  });
});
