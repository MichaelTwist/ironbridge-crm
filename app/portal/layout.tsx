import { Logo } from '@/components/Logo';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { signOut } from '@/app/sign-in/actions';

export const metadata = { title: 'Client portal · IronBridge' };

/**
 * The client portal's own frame: no HQ menu, search or links into HQ. A client only ever sees
 * this layout and the page under it.
 */
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Logo />
          <div className="flex items-center gap-4">
            <ThemeSwitch />
            <form action={signOut}>
              <button
                type="submit"
                className="min-h-11 text-sm text-muted underline underline-offset-4"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
