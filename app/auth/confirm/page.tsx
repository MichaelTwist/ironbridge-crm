import { Logo } from '@/components/Logo';
import { redirect } from 'next/navigation';
import { PRODUCT_NAME } from '@/lib/brand';
import { confirmLink } from '@/app/sign-in/actions';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: `Continue signing in · ${PRODUCT_NAME}` };

/**
 * The emailed link lands here. Opening it doesn't sign in: email scanners (e.g. Microsoft 365
 * Safe Links) open links before people do and would otherwise use them up. The button does.
 */
export default async function ConfirmPage({ searchParams }: Props) {
  const tokenHash = (await searchParams).token_hash;
  if (typeof tokenHash !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(tokenHash)) {
    redirect('/sign-in?error=link');
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-16">
      <Logo />
      <section className="rounded-panel border border-line bg-surface p-6">
        <h1 className="font-display text-xl font-semibold text-charcoal">Continue signing in</h1>
        <form action={confirmLink} className="mt-4">
          <input type="hidden" name="token_hash" value={tokenHash} />
          <button
            type="submit"
            className="min-h-12 w-full rounded-full bg-network px-6 py-3 font-semibold text-on-accent hover:bg-network-bright"
          >
            Continue signing in
          </button>
        </form>
      </section>
    </main>
  );
}
