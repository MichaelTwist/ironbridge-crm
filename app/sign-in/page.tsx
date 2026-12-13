import { Logo } from '@/components/Logo';
import { CODE_LOCKED_MESSAGE, SIGN_IN_BUSY_MESSAGE } from '@/lib/auth/messages';
import { PRODUCT_NAME } from '@/lib/brand';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/auth/safe-next';
import { homePath } from '@/lib/auth/session';
import { requestSignIn, verifyCode } from './actions';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const field =
  'mt-1 w-full rounded-tile border border-line bg-surface px-4 py-3 text-base text-charcoal aria-[invalid=true]:border-iron';
const button =
  'mt-4 min-h-12 w-full rounded-full bg-network px-6 py-3 font-semibold text-on-accent hover:bg-network-bright';

export const metadata = { title: `Sign in · ${PRODUCT_NAME}` };

export default async function SignInPage({ searchParams }: Props) {
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : null);
  const next = safeNext(one('next'));

  // Already signed in: straight to the dashboard, or to two-factor sign-in keeping `next`.
  const home = await homePath();
  if (home === '/mfa' && next) redirect(`/mfa?next=${encodeURIComponent(next)}`);
  if (home !== '/sign-in') redirect(home);
  const sent = one('sent') === '1';
  const error = one('error');

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-16">
      <Logo />
      <section className="rounded-panel border border-line bg-surface p-6">
        <h1 className="font-display text-xl font-semibold text-charcoal">Sign in</h1>

        {error === 'busy' && (
          <p role="alert" className="mt-3 text-sm text-iron">
            {SIGN_IN_BUSY_MESSAGE}
          </p>
        )}
        {error === 'link' && (
          <p role="alert" className="mt-3 text-sm text-iron">
            That link has expired or was already used. Request a new one.
          </p>
        )}

        <form action={requestSignIn} className="mt-4">
          {next && <input type="hidden" name="next" value={next} />}
          <label htmlFor="email" className="text-sm text-muted">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className={field}
          />
          <button type="submit" className={button}>
            Email me a sign-in link
          </button>
        </form>

        {sent && (
          <div className="mt-6 border-t border-line pt-6">
            <p role="status" className="text-sm text-iron">
              Check your email. If the address has an account, we&apos;ve sent a sign-in link and a
              code.
            </p>
            {error === 'locked' && (
              <p role="alert" className="mt-3 text-sm text-iron">
                {CODE_LOCKED_MESSAGE}
              </p>
            )}
            {error === 'code' && (
              <p role="alert" className="mt-3 text-sm text-iron">
                That code didn&apos;t work. Check it, or request a new link.
              </p>
            )}
            <form action={verifyCode} className="mt-4">
              {next && <input type="hidden" name="next" value={next} />}
              <label htmlFor="code" className="text-sm text-muted">
                Code from the email
              </label>
              <input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,10}"
                maxLength={10}
                required
                className={field}
              />
              <button type="submit" className={button}>
                Sign in
              </button>
            </form>
          </div>
        )}
      </section>
    </main>
  );
}
