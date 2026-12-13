import Link from 'next/link';

/** Tabs at the top of the Campaigns area. */
export function CampaignsNav({ current }: { current: 'campaigns' | 'lists' }) {
  const tab = (href: string, text: string, on: boolean) => (
    <Link
      href={href}
      aria-current={on ? 'page' : undefined}
      className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium ${
        on ? 'bg-network-soft text-network' : 'text-charcoal hover:bg-paper'
      }`}
    >
      {text}
    </Link>
  );
  return (
    <nav aria-label="Campaigns" className="mb-4 flex gap-2">
      {tab('/campaigns', 'Campaigns', current === 'campaigns')}
      {tab('/campaigns/lists', 'Mailing lists', current === 'lists')}
    </nav>
  );
}

/** Shown when campaign email can't go out yet, so nobody is surprised at Send. */
export function SetupNotice({ isAdmin }: { isAdmin: boolean }) {
  return (
    <p className="mb-4 rounded-tile bg-amber-soft px-3 py-2 text-sm text-amber">
      Campaign email isn&apos;t switched on yet, so you can build lists and drafts but not send.{' '}
      {isAdmin ? (
        <Link className="underline underline-offset-4" href="/settings#campaign-email">
          Set it up in Settings
        </Link>
      ) : (
        'An admin switches it on in Settings.'
      )}
    </p>
  );
}
