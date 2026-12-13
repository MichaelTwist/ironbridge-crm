import { notFound, redirect } from 'next/navigation';
import { ActionForm, SubmitButton, TextArea } from '@/components/ActionForm';
import { PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { CSV_COLUMNS, ITEM_CHANNELS, ITEM_KINDS, ITEM_STATUSES } from '@/lib/marketing-plan';
import { supabaseServer } from '@/lib/supabase/server';
import { importPlan } from '../../../actions';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Load plan from CSV · IronBridge CRM' };

export default async function ImportPlanPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/marketing/plans/${id}/import`);
  if (!session.canWrite) redirect(`/marketing/plans/${id}`);
  const supabase = await supabaseServer();
  const plan = must(
    await supabase.from('marketing_plan').select('id, name').eq('id', id).maybeSingle(),
    'plan',
  );
  if (!plan) notFound();
  return (
    <>
      <PageHeader title="Load activities from a CSV file" eyebrow={plan.name} />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <ActionForm action={importPlan} className="space-y-4">
          <input type="hidden" name="plan_id" value={id} />
          <div>
            <label htmlFor="file" className="text-sm font-medium">
              CSV file
            </label>
            <input
              id="file"
              name="file"
              type="file"
              accept=".csv,text/csv"
              className="mt-1 block w-full text-sm file:mr-3 file:min-h-11 file:rounded-full file:border file:border-line file:bg-surface file:px-4 file:text-sm"
            />
          </div>
          <TextArea name="csv" label="Or paste it here" rows={10} />
          <SubmitButton>Load activities</SubmitButton>
          <p className="text-sm text-muted">
            Nothing is loaded unless every row is right; any problems are listed by row. Loading the
            same file again updates activities with the same ref and leaves the rest alone. A blank
            status keeps whatever status is already set here.
          </p>
        </ActionForm>
        <Panel title="The format">
          <p className="text-sm">A header row, then one activity per row. Columns:</p>
          <p className="mt-2 font-mono text-xs break-words">{CSV_COLUMNS.join(', ')}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            <li>
              <strong className="text-charcoal">ref</strong> and{' '}
              <strong className="text-charcoal">title</strong> are required. A ref is short, like
              MKT-001.
            </li>
            <li>kind: {ITEM_KINDS.join(', ')}</li>
            <li>channel: {ITEM_CHANNELS.join(', ')} or blank</li>
            <li>status: {ITEM_STATUSES.join(', ')} or blank</li>
            <li>start and due: dates like 2027-01-13 (or 13/01/2027)</li>
            <li>owner: a name; it&apos;s linked to a CRM user when it matches one</li>
            <li>depends_on: refs separated by semicolons</li>
            <li>link: an https:// address</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
