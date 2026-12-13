import { describe, expect, it } from 'vitest';
import {
  bodyHtml,
  bodyText,
  fromHeader,
  merge,
  renderCampaignEmail,
  replyAddress,
  tokenFromReplyAddress,
  unknownMergeFields,
  unsubscribeUrl,
} from './campaign-email';

const ann = { first_name: 'Ann', last_name: 'Example', organisation: 'Example Widgets Ltd' };
const token = 'a'.repeat(48);

describe('merge fields', () => {
  it('fills in the known fields, with spaces allowed inside the braces', () => {
    expect(merge('Hi {{first_name}} {{ last_name }} of {{company}} ({{full_name}})', ann)).toBe(
      'Hi Ann Example of Example Widgets Ltd (Ann Example)',
    );
  });
  it('says "your business" when the contact has no organisation', () => {
    expect(merge('{{company}}', { ...ann, organisation: null })).toBe('your business');
  });
  it('leaves unknown fields alone and reports them', () => {
    expect(merge('{{nickname}}', ann)).toBe('{{nickname}}');
    expect(unknownMergeFields('Hi {{first_name}} {{nickname}} {{nickname}}')).toEqual([
      '{{nickname}}',
    ]);
  });
});

describe('body formatting', () => {
  it('escapes HTML so a body can never inject markup', () => {
    expect(bodyHtml('<script>alert(1)</script> & "x"')).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;',
    );
  });
  it('makes paragraphs, line breaks, lists, bold and links', () => {
    const html = bodyHtml(
      'Line one\nline two\n\n- first\n- **second**\n\nSee [our site](https://example.com/a?b=1&c=2) or https://example.org.',
    );
    expect(html).toContain('Line one<br>line two');
    expect(html).toContain('<li style="margin:0 0 6px">first</li>');
    expect(html).toContain('<strong>second</strong>');
    expect(html).toContain('href="https://example.com/a?b=1&amp;c=2"');
    expect(html).toContain('>our site</a>');
    expect(html).toContain('href="https://example.org"');
  });
  it('refuses non-web links', () => {
    expect(bodyHtml('[x](javascript:alert(1))')).not.toContain('href');
  });
  it('writes a plain-text version with links spelled out', () => {
    expect(bodyText('Hello **there**\n\n- [site](https://example.com)')).toBe(
      'Hello there\n\n- site (https://example.com)',
    );
  });
});

describe('renderCampaignEmail', () => {
  const email = renderCampaignEmail({
    subject: 'News for {{company}}\r\nBcc: someone@example.com',
    preheader: 'A short preview',
    body: 'Dear {{first_name}},\n\nThanks.',
    recipient: ann,
    footerText: 'IronBridge Applied Solutions Limited\nRegistered in England and Wales',
    unsubscribeUrl: unsubscribeUrl('https://crm.example.com/', token),
    logoUrl: 'https://crm.example.com/brand/ironbridge-logo-light.png',
  });
  it('merges the subject and keeps it on one line', () => {
    expect(email.subject).toBe('News for Example Widgets Ltd Bcc: someone@example.com');
  });
  it('has the body, footer, logo and unsubscribe link in both versions', () => {
    expect(email.html).toContain('Dear Ann,');
    expect(email.html).toContain('Registered in England and Wales');
    expect(email.html).toContain('width="280"');
    expect(email.html).toContain(`https://crm.example.com/unsubscribe/${token}`);
    expect(email.text).toContain('Dear Ann,');
    expect(email.text).toContain(`https://crm.example.com/unsubscribe/${token}`);
    expect(email.html).toContain('A short preview');
  });
});

describe('addresses', () => {
  it('round-trips the reply address token', () => {
    const addr = replyAddress('reply.example.com', token);
    expect(addr).toBe(`r-${token}@reply.example.com`);
    expect(tokenFromReplyAddress(addr)).toBe(token);
    expect(tokenFromReplyAddress(`Ann <${addr.toUpperCase()}>`)).toBe(token);
    expect(tokenFromReplyAddress(addr, 'other.example.com')).toBeNull();
    expect(tokenFromReplyAddress('hello@example.com')).toBeNull();
  });
  it('makes a safe From header', () => {
    expect(fromHeader('IronBridge "Applied" <Solutions>', 'hello@example.com')).toBe(
      '"IronBridge Applied Solutions" <hello@example.com>',
    );
  });
});

describe('preview HTML', () => {
  it('has no inline styles when unstyled', () => {
    expect(bodyHtml('Hi\n\n- [a](https://example.com)', false)).toBe(
      '<p>Hi</p>\n<ul><li><a href="https://example.com">a</a></li></ul>',
    );
  });
});
