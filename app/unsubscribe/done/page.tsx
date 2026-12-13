import { COMPANY_NAME } from '@/lib/brand';

export const metadata = { title: `Unsubscribe · ${COMPANY_NAME}`, robots: { index: false } };

type Props = { searchParams: Promise<{ ok?: string }> };

export default async function UnsubscribedPage({ searchParams }: Props) {
  const { ok } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="font-display text-[28px] font-semibold text-charcoal">
        {ok === '1' ? "You're unsubscribed" : 'That link has expired'}
      </h1>
      <p className="mt-2 text-muted">
        {ok === '1'
          ? `You won't get any more marketing emails from ${COMPANY_NAME}. Sorry to see you go.`
          : `We couldn't find that subscription. Reply to any of our emails and we'll take you off by hand.`}
      </p>
    </main>
  );
}
