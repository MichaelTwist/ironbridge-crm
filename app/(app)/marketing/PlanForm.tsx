import { ActionForm, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { savePlan } from './actions';

export function PlanForm({
  plan,
}: {
  plan?: {
    id: string;
    name: string;
    summary: string | null;
    starts_on: string | null;
    ends_on: string | null;
  };
}) {
  return (
    <ActionForm action={savePlan} className="max-w-2xl space-y-4">
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <TextInput
        name="name"
        label="Plan name"
        defaultValue={plan?.name}
        required
        hint="e.g. Launch plan, first six months"
      />
      <TextArea name="summary" label="Goals and summary" defaultValue={plan?.summary} rows={5} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput name="starts_on" label="Starts" type="date" defaultValue={plan?.starts_on} />
        <TextInput name="ends_on" label="Ends" type="date" defaultValue={plan?.ends_on} />
      </div>
      <SubmitButton>{plan ? 'Save plan' : 'Create plan'}</SubmitButton>
    </ActionForm>
  );
}
