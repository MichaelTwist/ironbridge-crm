import 'server-only';
import Link from 'next/link';
import { loadCreditName } from '@/lib/data/framework';

function Tabs({
  label,
  tabs,
  current,
}: {
  label: string;
  tabs: [key: string, href: string, text: string][];
  current: string;
}) {
  return (
    // Stays pinned under the module bar (49px tall) while the page scrolls.
    <nav
      aria-label={label}
      className="sticky top-[49px] z-[5] -mx-4 -mt-2 mb-6 overflow-x-auto border-b border-line bg-paper px-4 sm:-mx-8 sm:px-8 print:hidden"
    >
      <ul className="flex gap-1">
        {tabs.map(([key, href, text]) => {
          const on = key === current;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={on ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap ${
                  on
                    ? 'border-network text-network'
                    : 'border-transparent text-muted hover:text-charcoal'
                }`}
              >
                {text}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export type ClientTab =
  'overview' | 'money' | 'discovery' | 'registers' | 'build' | 'credits' | 'summary';

/** Tabs across the top of every page about one client organisation. */
export async function ClientTabs({ id, current }: { id: string; current: ClientTab }) {
  const base = `/organisations/${id}`;
  return (
    <Tabs
      label="Client"
      current={current}
      tabs={[
        ['overview', base, 'Overview'],
        ['money', `${base}/money`, 'Money'],
        ['discovery', `${base}/discovery`, 'Discovery'],
        ['registers', `${base}/registers`, 'Registers'],
        ['build', `${base}/build`, 'What to build next'],
        ['credits', `${base}/credits`, await loadCreditName()],
        ['summary', `${base}/summary`, 'Client view'],
      ]}
    />
  );
}

export type EngagementTab = 'overview' | 'programme' | 'framework' | 'time' | 'money';

/** Tabs across the top of every page about one engagement. */
export function EngagementTabs({ id, current }: { id: string; current: EngagementTab }) {
  const base = `/engagements/${id}`;
  return (
    <Tabs
      label="Engagement"
      current={current}
      tabs={[
        ['overview', base, 'Overview'],
        ['programme', `${base}/programme`, 'Plan'],
        ['framework', `${base}/framework`, 'Stages and gates'],
        ['time', `${base}/time`, 'Time'],
        ['money', `${base}/money`, 'Money'],
      ]}
    />
  );
}
