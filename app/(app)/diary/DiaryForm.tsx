import {
  ActionForm,
  Checkbox,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from '@/components/ActionForm';
import type { Database } from '@/lib/database.types';
import { contactOptions, engagementOptions, organisationOptions } from '@/lib/data/options';
import { DIARY_KINDS, label } from '@/lib/schemas';
import { utcToLondonInput } from '@/lib/time';
import { saveDiaryEntry } from './actions';

type Entry = Database['public']['Tables']['diary_entry']['Row'];
type Links = {
  organisation_id?: string | null;
  contact_id?: string | null;
  engagement_id?: string | null;
};

export async function DiaryForm({
  entry,
  links,
  start,
}: {
  entry?: Entry;
  links?: Links;
  start?: string;
}) {
  const [orgs, people, work] = await Promise.all([
    organisationOptions(),
    contactOptions(),
    engagementOptions(),
  ]);
  return (
    <ActionForm action={saveDiaryEntry} className="max-w-2xl space-y-4">
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <Select
        name="kind"
        label="Type"
        defaultValue={entry?.kind ?? 'meeting'}
        options={DIARY_KINDS.map((k) => ({ value: k, label: label(k) }))}
      />
      <TextInput name="title" label="Title" defaultValue={entry?.title} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput
          name="starts_at"
          label="Start"
          type="datetime-local"
          required
          defaultValue={entry ? utcToLondonInput(entry.starts_at) : start}
          hint="UK time"
        />
        <TextInput
          name="ends_at"
          label="End"
          type="datetime-local"
          defaultValue={entry?.ends_at ? utcToLondonInput(entry.ends_at) : ''}
        />
      </div>
      <Checkbox name="all_day" label="All day" defaultChecked={entry?.all_day ?? false} />
      <TextInput name="location" label="Location or link" defaultValue={entry?.location} />
      <TextArea name="details" label="Details" defaultValue={entry?.details} />
      <fieldset className="space-y-4 rounded-tile border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Linked to</legend>
        <Select
          name="organisation_id"
          label="Organisation"
          blank="None"
          options={orgs}
          defaultValue={entry?.organisation_id ?? links?.organisation_id ?? ''}
        />
        <Select
          name="contact_id"
          filterBy="organisation_id"
          label="Contact"
          blank="None"
          options={people}
          defaultValue={entry?.contact_id ?? links?.contact_id ?? ''}
        />
        <Select
          name="engagement_id"
          filterBy="organisation_id"
          label="Engagement"
          blank="None"
          options={work}
          defaultValue={entry?.engagement_id ?? links?.engagement_id ?? ''}
        />
      </fieldset>
      <SubmitButton>{entry ? 'Save changes' : 'Add to diary'}</SubmitButton>
    </ActionForm>
  );
}
