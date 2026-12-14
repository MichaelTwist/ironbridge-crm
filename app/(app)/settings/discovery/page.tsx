import Link from 'next/link';
import { redirect } from 'next/navigation';
import { fieldClass, linkClass, PageHeader, Panel, primaryButton } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { CATEGORIES, CATEGORY_LABELS } from '@/lib/discovery';
import { supabaseServer } from '@/lib/supabase/server';
import { saveDiscoveryQuestions } from './actions';
import { SettingsTabs } from '@/components/RecordTabs';

export const metadata = { title: 'Discovery questions · Settings · IronBridge CRM' };

export default async function DiscoverySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const session = await requireSession('/settings/discovery');
  if (session.role !== 'admin') redirect('/home');
  const { saved } = await searchParams;
  const supabase = await supabaseServer();
  const questions = must(
    await supabase
      .from('discovery_question')
      .select('category, body, guidance')
      .eq('active', true)
      .order('sort_order'),
    'questions',
  );
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/settings">
          Settings
        </Link>
      </nav>
      <PageHeader title="Discovery questions" />
      <SettingsTabs current="discovery" />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Saved. New sessions use these questions; past sessions keep theirs.
        </p>
      )}
      <p className="mb-6 max-w-2xl text-sm text-muted">
        One question per line. Add a short scoring guide after a bar, e.g.{' '}
        <code>Are processes written down? | 0 nothing; 2 some; 4 all, current</code>. Each answer is
        scored 0 (nothing in place) to 4 (fully in place), and the scores make the Bridge Score.
      </p>
      <form action={saveDiscoveryQuestions} className="space-y-6">
        {CATEGORIES.map((c) => (
          <Panel key={c} title={CATEGORY_LABELS[c]}>
            <label className="sr-only" htmlFor={c}>
              {CATEGORY_LABELS[c]} questions
            </label>
            <textarea
              id={c}
              name={c}
              rows={8}
              className={`${fieldClass} font-mono text-sm`}
              defaultValue={questions
                .filter((q) => q.category === c)
                .map((q) => (q.guidance ? `${q.body} | ${q.guidance}` : q.body))
                .join('\n')}
            />
          </Panel>
        ))}
        <button type="submit" className={primaryButton}>
          Save questions
        </button>
      </form>
    </>
  );
}
