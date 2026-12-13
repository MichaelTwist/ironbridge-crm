import { describe, expect, it } from 'vitest';
import { signWebhook, verifyWebhook } from './webhook-signature';

// A made-up secret in the Svix format (whsec_ + base64), not a real one.
const secret = `whsec_${btoa('example-signing-secret-32-bytes!!')}`;
const body = '{"type":"email.opened","data":{"email_id":"x"}}';
const now = 1_800_000_000;

describe('verifyWebhook', () => {
  it('accepts a correctly signed, recent webhook', async () => {
    const sig = await signWebhook(secret, 'msg_1', String(now), body);
    expect(
      await verifyWebhook(
        secret,
        { id: 'msg_1', timestamp: String(now), signature: `v1,${sig}` },
        body,
        now,
      ),
    ).toBe(true);
  });
  it('accepts when one of several signatures matches', async () => {
    const sig = await signWebhook(secret, 'msg_1', String(now), body);
    expect(
      await verifyWebhook(
        secret,
        { id: 'msg_1', timestamp: String(now), signature: `v1,bm9wZQ== v1,${sig}` },
        body,
        now,
      ),
    ).toBe(true);
  });
  it('refuses a changed body, wrong id, old timestamp or missing header', async () => {
    const sig = await signWebhook(secret, 'msg_1', String(now), body);
    const h = { id: 'msg_1', timestamp: String(now), signature: `v1,${sig}` };
    expect(await verifyWebhook(secret, h, `${body} `, now)).toBe(false);
    expect(await verifyWebhook(secret, { ...h, id: 'msg_2' }, body, now)).toBe(false);
    expect(await verifyWebhook(secret, h, body, now + 301)).toBe(false);
    expect(await verifyWebhook(secret, { ...h, signature: null }, body, now)).toBe(false);
    expect(await verifyWebhook('', h, body, now)).toBe(false);
  });
});
