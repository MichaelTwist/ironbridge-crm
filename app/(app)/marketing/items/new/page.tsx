import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { ItemForm } from '../../ItemForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Add activity · IronBridge CRM' };

/** Suggests the next ref after the highest number in use, keeping its prefix (MKT-049 → MKT-050). */
function nextRef(refs: string[]): string {
  let best: { prefix: string; n: number; width: number } | null = null;
  for (const r of refs) {
    const m = /^(.*?)(\d+)$/.exec(r);
    if (m && (!best || Number(m[2]) > best.n))
      best = { prefix: m[1]!, n: Number(m[2]), width: m[2]!.length };
  }
  if (!best) return 'MKT-001';
  return `${best.prefix}${String(best.n + 1).padStart(best.width, '0')}`;
}

export default async function NewItemPage({ searchParams }: Props) {
  const plan = (await searchParams).plan;
  if (!isUuid(plan)) notFound();
  const session = await requireSession(`/marketing/items/new`);
  if (!session.canWrite) redirect(`/marketing/plans/${plan}`);
  const supabase = await supabaseServer();
  const p = must(
    await supabase.from('marketing_plan').select('id, name').eq('id', plan).maybeSingle(),
    'plan',
  );
  if (!p) notFound();
  const { data: refs } = await supabase.from('marketing_item').select('ref').eq('plan_id', plan);
  return (
    <>
      <PageHeader title="Add activity" eyebrow={p.name} />
      <ItemForm planId={plan} nextRef={nextRef((refs ?? []).map((r) => r.ref))} />
    </>
  );
}
