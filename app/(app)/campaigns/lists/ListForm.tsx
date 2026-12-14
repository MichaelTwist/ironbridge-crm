import { ActionForm, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { saveList } from '../actions';

export function ListForm({
  list,
}: {
  list?: { id: string; name: string; description: string | null };
}) {
  return (
    <ActionForm action={saveList} className="max-w-2xl space-y-4">
      {list && <input type="hidden" name="id" value={list.id} />}
      <TextInput
        name="name"
        label="List name"
        defaultValue={list?.name}
        required
        hint="e.g. Newsletter, Clients, Local manufacturers"
      />
      <TextArea name="description" label="What it's for" defaultValue={list?.description} />
      <SubmitButton>{list ? 'Save list' : 'Create list'}</SubmitButton>
    </ActionForm>
  );
}
