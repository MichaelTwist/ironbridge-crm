import { Logo } from '@/components/Logo';
import { SIGN_IN_BUSY_MESSAGE, totpLockedMessage } from '@/lib/auth/messages';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/auth/safe-next';
import { homePath } from '@/lib/auth/session';
import { PRODUCT_NAME } from '@/lib/brand';
import { supabaseServer } from '@/lib/supabase/server';
import { signOut } from '@/app/sign-in/actions';
import { verifyTotp } from './actions';
import { MfaSetup } from './setup';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: `Two-factor sign-in · ${PRODUCT_NAME}` };

const field =
  'mt-1 w-full rounded-tile border border-line bg-surface px-4 py-3 text-base text-charcoal aria-[invalid=true]:border-iron';
const button =
  'mt-4 min-h-12 w-full rounded-full bg-network px-6 py-3 font-semibold text-on-accent hover:bg-network-bright';

const ERRORS: Record<string, string> = {
  code: "That code didn't work. Check the time on your phone and try again.",
  unavailable: "We couldn't check the code just now. Try again in a moment.",
};

/**
 * The second sign-in step. A first-time user sets up an authenticator app; after that, they enter
 * its 6-digit code. Until this step is done the database shows nothing. Loading this page never
 * creates or removes anything: set-up starts with a button.
 */
export default async function MfaPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === 'string' ? params.next : null);
  const errorKey =
    typeof params.error === 'string' && Object.hasOwn(ERRORS, params.error) ? params.error : null;
  // A lock: the minutes come from the address, so only a whole number 1 to 1440 is shown.
  const lockedMinutes =
    params.error === 'locked' &&
    typeof params.minutes === 'string' &&
    /^\d{1,4}$/.test(params.minutes)
      ? Number(params.minutes)
      : null;
  const lockMessage =
    lockedMinutes !== null && lockedMinutes >= 1 && lockedMinutes <= 1440
      ? totpLockedMessage(lockedMinutes)
      : params.error === 'locked'
        ? totpLockedMessage(15)
        : params.error === 'busy'
          ? SIGN_IN_BUSY_MESSAGE
          : null;

  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) redirect('/sign-in');
  if (claims.claims.aal === 'aal2') redirect(next ?? (await homePath()));

  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp[0];

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-16">
      <Logo />
      <section className="rounded-panel border border-line bg-surface p-6">
        {error ? (
          <>
            <h1 className="font-display text-xl font-semibold text-charcoal">Two-factor sign-in</h1>
            <p role="alert" className="mt-2 text-sm text-iron">
              We couldn&apos;t load your sign-in settings. Reload the page to try again.
            </p>
          </>
        ) : verified ? (
          <>
            <h1 className="font-display text-xl font-semibold text-charcoal">Two-factor sign-in</h1>
            <p className="mt-2 text-sm text-muted">
              Enter the 6-digit code from your authenticator app.
            </p>
            {(errorKey || lockMessage) && (
              <p role="alert" id="mfa-error" className="mt-3 text-sm text-iron">
                {lockMessage ?? ERRORS[errorKey!]}
              </p>
            )}
            <form action={verifyTotp} className="mt-4">
              {next && <input type="hidden" name="next" value={next} />}
              <input type="hidden" name="factorId" value={verified.id} />
              <label htmlFor="code" className="text-sm text-muted">
                6-digit code
              </label>
              <input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                aria-invalid={errorKey || lockMessage ? true : undefined}
                aria-describedby={errorKey || lockMessage ? 'mfa-error' : undefined}
                className={field}
              />
              <button type="submit" className={button}>
                Verify
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="font-display text-xl font-semibold text-charcoal">
              Set up your authenticator app
            </h1>
            <MfaSetup next={next} />
          </>
        )}
        <form action={signOut} className="mt-4">
          <button
            type="submit"
            className="min-h-12 text-sm text-muted underline underline-offset-4"
          >
            Sign out
          </button>
        </form>
      </section>
    </main>
  );
}
