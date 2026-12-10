// Message text for enquiry alerts. Pure functions, unit-tested from the app's Vitest suite.

export type EnquiryForAlert = {
  id: string;
  name: string;
  company: string | null;
  email: string;
  business_size: string | null;
  message: string;
  received_at: string;
};

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));

/** WhatsApp template body parameters: {{1}} name, {{2}} company. Minimal personal data. */
export function whatsappParams(e: EnquiryForAlert): [string, string] {
  // WhatsApp rejects parameters with new lines, tabs or more than 4 spaces in a row.
  const clean = (s: string) =>
    s
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim()
      .slice(0, 100);
  return [clean(e.name) || 'Someone', clean(e.company ?? '') || 'no company given'];
}

export function emailText(e: EnquiryForAlert, crmUrl: string): string {
  return [
    `New website enquiry, ${when(e.received_at)}`,
    '',
    `Name: ${e.name}`,
    `Company: ${e.company ?? 'not given'}`,
    `Email: ${e.email}`,
    `Business size: ${e.business_size ?? 'not given'}`,
    '',
    e.message,
    '',
    crmUrl ? `Open in the CRM: ${crmUrl.replace(/\/$/, '')}/enquiries` : '',
  ].join('\n');
}

export function emailHtml(e: EnquiryForAlert, crmUrl: string): string {
  const link = crmUrl
    ? `<p><a href="${esc(crmUrl.replace(/\/$/, ''))}/enquiries">Open in the CRM</a></p>`
    : '';
  return `<div style="font-family:Montserrat,Arial,sans-serif;color:#2b3238">
<h2 style="margin:0 0 8px">New website enquiry</h2>
<p style="color:#5b636b;margin:0 0 16px">${esc(when(e.received_at))}</p>
<table cellpadding="4" style="border-collapse:collapse">
<tr><td><strong>Name</strong></td><td>${esc(e.name)}</td></tr>
<tr><td><strong>Company</strong></td><td>${esc(e.company ?? 'not given')}</td></tr>
<tr><td><strong>Email</strong></td><td><a href="mailto:${esc(e.email)}">${esc(e.email)}</a></td></tr>
<tr><td><strong>Business size</strong></td><td>${esc(e.business_size ?? 'not given')}</td></tr>
</table>
<p style="white-space:pre-wrap;border-left:3px solid #1a7fe2;padding-left:12px">${esc(e.message)}</p>
${link}
<p style="color:#5b636b;font-size:12px">Reply to this email to answer them directly.</p>
</div>`;
}
