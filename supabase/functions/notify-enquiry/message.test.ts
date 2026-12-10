import { describe, expect, it } from 'vitest';
import { emailHtml, emailText, whatsappParams, type EnquiryForAlert } from './message';

const enquiry: EnquiryForAlert = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Jane Example',
  company: 'Example Works Ltd',
  email: 'jane@example.com',
  business_size: '10-49',
  message: 'Hello,\nWe need help with <ISO 9001>.',
  received_at: '2026-12-10T19:30:00Z',
};

describe('enquiry alert messages', () => {
  it('WhatsApp carries only the name and company', () => {
    expect(whatsappParams(enquiry)).toEqual(['Jane Example', 'Example Works Ltd']);
    const all = JSON.stringify(whatsappParams(enquiry));
    expect(all).not.toContain('jane@example.com');
    expect(all).not.toContain('ISO');
  });

  it('WhatsApp parameters have no line breaks and a fallback company', () => {
    expect(whatsappParams({ ...enquiry, name: 'Jane\n\tExample', company: null })).toEqual([
      'Jane Example',
      'no company given',
    ]);
  });

  it('the email has the full message, UK time and a CRM link', () => {
    const text = emailText(enquiry, 'https://crm.example/');
    expect(text).toContain('We need help with <ISO 9001>.');
    expect(text).toContain('10 Dec 2026, 19:30');
    expect(text).toContain('https://crm.example/enquiries');
  });

  it('the HTML email escapes what the visitor typed', () => {
    const html = emailHtml({ ...enquiry, name: '<script>x</script>' }, '');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;ISO 9001&gt;');
  });
});
