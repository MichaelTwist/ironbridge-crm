import { notFound } from 'next/navigation';
import { COMPANY_NAME } from '@/lib/brand';
import { primaryButton } from '@/components/ui';
import { unsubscribe } from './actions';

export const metadata = { title: `Unsubscribe · ${COMPANY_NAME}`, robots: { index: false } };

type Props = { params: Promise<{ token: string }> };

/**
 * The page behind the unsubscribe link in every campaign email. Opening it changes nothing (mail
 * scanners open links); the button does. Mail apps' own one-click button posts to ./one-click.
 */
export default async function UnsubscribePage({ params }: Props) {
  const { token } = await params;
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="font-display text-[28px] font-semibold text-charcoal">Unsubscribe</h1>
      <p className="mt-2 text-muted">
        Stop receiving marketing emails from {COMPANY_NAME}? We&apos;ll still reply if you write to
        us.
      </p>
      <form action={unsubscribe} className="mt-6">
        <input type="hidden" name="token" value={token} />
        <button type="submit" className={primaryButton}>
          Unsubscribe me
        </button>
      </form>
    </main>
  );
}
