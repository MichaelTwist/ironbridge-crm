import {
  ActionForm,
  FieldError,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from '@/components/ActionForm';
import type { ProgrammeTaskRow } from '@/lib/data/programme';
import { saveProgrammeTask } from './actions';

export function TaskForm({
  engagementId,
  task,
  others,
  follows,
  owners,
  stages,
  creditName,
}: {
  engagementId: string;
  task?: ProgrammeTaskRow;
  others: { id: string; name: string; number: number }[];
  follows: string[];
  owners: { value: string; label: string }[];
  stages: { value: string; label: string }[];
  creditName: string;
}) {
  const following = new Set(follows);
  return (
    <ActionForm action={saveProgrammeTask} className="max-w-2xl space-y-4">
      <input type="hidden" name="engagement_id" value={engagementId} />
      {task && <input type="hidden" name="id" value={task.id} />}
      <TextInput name="name" label="Task or milestone" defaultValue={task?.name} required />
      <div className="grid gap-4 sm:grid-cols-4">
        <TextInput
          name="duration_days"
          label="Duration (working days)"
          inputMode="numeric"
          defaultValue={task?.duration_days ?? 5}
          hint="0 makes it a milestone"
          required
        />
        <TextInput
          name="percent_complete"
          label="Progress (%)"
          inputMode="numeric"
          defaultValue={task?.percent_complete ?? 0}
          required
        />
        <TextInput
          name="start_no_earlier_than"
          label="Not before"
          type="date"
          defaultValue={task?.start_no_earlier_than}
          hint="Optional"
        />
        <TextInput
          name="credits"
          label={creditName}
          inputMode="decimal"
          defaultValue={task?.credits ?? 0}
          hint="Allocated to this task"
          required
        />
      </div>
      {stages.length > 0 && (
        <Select
          name="stage_id"
          label="Stage"
          defaultValue={task?.stage_id ?? ''}
          options={[{ value: '', label: 'No stage' }, ...stages]}
        />
      )}
      <Select
        name="owner_id"
        label="Owner"
        defaultValue={task?.owner_id ?? ''}
        options={[{ value: '', label: 'Nobody yet' }, ...owners]}
      />
      {others.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Starts after</legend>
          <p className="text-xs text-muted">
            Tick the tasks that must finish before this one starts.
          </p>
          <div className="grid gap-1 sm:grid-cols-2">
            {others.map((o) => (
              <label key={o.id} className="flex min-h-9 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="follows"
                  value={o.id}
                  defaultChecked={following.has(o.id)}
                  className="size-4 accent-network"
                />
                <span className="text-muted tabular-nums">{o.number}.</span> {o.name}
              </label>
            ))}
          </div>
          <FieldError name="follows" />
        </fieldset>
      )}
      <TextArea name="notes" label="Description" defaultValue={task?.notes} />
      <SubmitButton>{task ? 'Save task' : 'Add to programme'}</SubmitButton>
    </ActionForm>
  );
}
