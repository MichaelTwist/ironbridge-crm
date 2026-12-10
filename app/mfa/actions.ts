'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  attemptThrottle,
  clientIp,
  recordSuccess,
  SIGN_IN_BUSY_MESSAGE,
  throttleKeys,
  totpLockedMessage,
} from '@/lib/auth/throttle';
import { z } from 'zod';
import { safeNext } from '@/lib/auth/safe-next';
import { homePath } from '@/lib/auth/session';

const minutesToWait = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));
import { supabaseServer } from '@/lib/supabase/server';

const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/);
const factorSchema = z.string().uuid();

function withNext(path: string, next: string | null): string {
  if (!next) return path;
  return `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`;
}

/** Strips any data: prefix and returns a properly encoded SVG data URL. */
function qrDataUrl(qr: string): string {
  const svg = qr.startsWith('data:') ? qr.slice(qr.indexOf(',') + 1) : qr;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Checks a code for the person's own TOTP factor (looked up, never trusted from the form). On
 * success the session becomes AAL2. Returns whether it worked.
 */
type Result = 'ok' | 'code' | 'unavailable' | 'busy' | { locked: number };
async function check(factorId: unknown, code: unknown): Promise<Result> {
  const parsedCode = codeSchema.safeParse(code);
  const parsedFactor = factorSchema.safeParse(factorId);
  if (!parsedCode.success || !parsedFactor.success) return 'code';
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return 'unavailable';
  const ip = clientIp(await headers());
  let keys;
  try {
    keys = throttleKeys({ kind: 'totp', userId: claims.claims.sub, ip });
  } catch {
    return 'busy';
  }
  // Counted before the code is tried, so guesses sent at the same moment still count one at a time.
  const verdict = await attemptThrottle('totp', keys);
  if (!verdict.allowed)
    return verdict.reason === 'busy'
      ? 'busy'
      : { locked: minutesToWait(verdict.retryAfterSeconds) };
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) return 'unavailable';
  if (!factors.all.some((f) => f.id === parsedFactor.data && f.factor_type === 'totp'))
    return 'code';
  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsedFactor.data,
    code: parsedCode.data,
  });
  if (verifyError) return 'code';
  await recordSuccess('totp', keys);
  return 'ok';
}

/** The verify page (a factor already set up): a wrong code reloads with a message. */
export async function verifyTotp(formData: FormData) {
  const next = safeNext(formData.get('next')?.toString());
  const result = await check(formData.get('factorId'), formData.get('code'));
  if (typeof result === 'object')
    redirect(withNext(`/mfa?error=locked&minutes=${result.locked}`, next));
  if (result !== 'ok') redirect(withNext(`/mfa?error=${result}`, next));
  redirect(next ?? (await homePath()));
}

export type SetupState =
  | null
  | { stage: 'error'; message: string }
  | { stage: 'scan'; factorId: string; qr: string; secret: string; uri: string; message?: string };

/**
 * The set-up page's one action. "start" (a button; loading the page never creates a key) removes
 * half-finished set-ups and creates a new key, shown as a QR code and text. "finish" checks the
 * first code; a wrong code keeps the same key on screen with a message, so nobody rescans.
 */
export async function setupAction(previous: SetupState, formData: FormData): Promise<SetupState> {
  if (formData.get('intent') === 'finish') return finishSetup(previous, formData);
  return startSetup();
}

async function startSetup(): Promise<SetupState> {
  const supabase = await supabaseServer();
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) return { stage: 'error', message: "We couldn't start set-up. Try again in a moment." };
  for (const f of factors.all) {
    if (f.factor_type === 'totp' && f.status !== 'verified') {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }
  const { data, error: enrolError } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Authenticator app',
  });
  if (enrolError || !data) {
    return { stage: 'error', message: "We couldn't start set-up. Try again in a moment." };
  }
  return {
    stage: 'scan',
    factorId: data.id,
    qr: qrDataUrl(data.totp.qr_code),
    secret: data.totp.secret,
    uri: data.totp.uri,
  };
}

async function finishSetup(previous: SetupState, formData: FormData): Promise<SetupState> {
  // The factor id comes back from the browser, so check() confirms it is the person's own.
  if (!previous || previous.stage !== 'scan') return previous;
  const next = safeNext(formData.get('next')?.toString());
  const result = await check(previous.factorId, formData.get('code'));
  if (result === 'ok') redirect(next ?? (await homePath()));
  return {
    ...previous,
    message:
      typeof result === 'object'
        ? totpLockedMessage(result.locked)
        : result === 'busy'
          ? SIGN_IN_BUSY_MESSAGE
          : result === 'unavailable'
            ? "We couldn't check the code just now. Try again in a moment."
            : "That code didn't work. Check the time on your phone and try again.",
  };
}
