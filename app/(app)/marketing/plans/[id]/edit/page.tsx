import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { PlanForm } from '../../../PlanForm';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Edit marketing plan · IronBridge CRM' };

export default async function EditPlanPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/marketing/plans/${id}/edit`);
  if (!session.canWrite) redirect(`/marketing/plans/${id}`);
  const supabase = await supabaseServer();
  const plan = must(
    await supabase
      .from('marketing_plan')
      .select('id, name, summary, starts_on, ends_on')
      .eq('id', id)
      .maybeSingle(),
    'plan',
  );
  if (!plan) notFound();
  return (
    <>
      <PageHeader title={`Edit ${plan.name}`} />
      <PlanForm plan={plan} />
    </>
  );
}
