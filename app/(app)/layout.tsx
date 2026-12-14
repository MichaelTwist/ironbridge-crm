import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { ModuleBar } from '@/components/ModuleBar';
import { ModuleProvider } from '@/components/ModuleContext';
import { NavLinks } from '@/components/NavLinks';
import { NewMenu } from '@/components/NewMenu';
import { loadCreditName } from '@/lib/data/framework';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { requireSession } from '@/lib/auth/session';
import { label } from '@/lib/schemas';
import { signOut } from '@/app/sign-in/actions';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const creditName = await loadCreditName();
  return (
    <ModuleProvider>
      <div className="min-h-dvh lg:grid lg:grid-cols-[280px_1fr] print:block">
        <aside className="border-b border-line print:hidden bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
          <div className="hidden shrink-0 px-5 pt-6 pb-4 lg:block">
            <Link href="/home" aria-label="Home">
              <Logo />
            </Link>
          </div>
          <div className="flex items-center justify-between px-4 py-3 lg:hidden">
            <Link href="/home" className="font-display font-semibold">
              IronBridge HQ
            </Link>
            <div className="flex items-center gap-3">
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
          <form action="/search" role="search" className="shrink-0 px-4 pb-3 lg:px-5">
            <label htmlFor="global-search" className="sr-only">
              Search everything
            </label>
            <input
              id="global-search"
              name="q"
              type="search"
              placeholder="Search everything"
              className="min-h-11 w-full rounded-tile border border-line bg-paper px-3 text-sm"
            />
          </form>
          {session.canWrite && <NewMenu />}
          <NavLinks creditName={creditName} isAdmin={session.role === 'admin'} />
          {/* Pinned under the menu, never over it: the menu scrolls if the screen is short. */}
          <div className="hidden shrink-0 border-t border-line px-5 py-4 text-sm lg:block">
            <p className="font-medium">{session.displayName}</p>
            <p className="text-muted">{label(session.role) || 'No role yet'}</p>
            <div className="mt-3">
              <ThemeSwitch />
            </div>
            <form action={signOut} className="mt-1">
              <button type="submit" className="min-h-11 text-muted underline underline-offset-4">
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <div className="min-w-0">
          <ModuleBar
            isAdmin={session.role === 'admin'}
            hidden={Object.entries(session.modules)
              .filter(([, level]) => level === 'none')
              .map(([m]) => m)}
          />
          <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 lg:py-10 print:max-w-none print:p-0">
            {!session.canWrite && (
              <p className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network print:hidden">
                You can view records but not change them.
              </p>
            )}
            {children}
          </main>
        </div>
      </div>
    </ModuleProvider>
  );
}
