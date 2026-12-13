import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { PlanForm } from '../../PlanForm';

export const metadata = { title: 'New marketing plan · IronBridge CRM' };

export default async function NewPlanPage() {
  const session = await requireSession('/marketing/plans/new');
  if (!session.canWrite) redirect('/marketing');
  return (
    <>
      <PageHeader title="New marketing plan" />
      <PlanForm />
    </>
  );
}
