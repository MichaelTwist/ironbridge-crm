import {
  ActionForm,
  Checkbox,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from '@/components/ActionForm';
import { label, ORGANISATION_KINDS } from '@/lib/schemas';
import type { Database } from '@/lib/database.types';
import { saveOrganisation } from './actions';

type Org = Database['public']['Tables']['organisation']['Row'];

export function OrganisationForm({ org }: { org?: Org }) {
  return (
    <ActionForm action={saveOrganisation} className="max-w-2xl space-y-4">
      {org && <input type="hidden" name="id" value={org.id} />}
      <TextInput name="name" label="Name" defaultValue={org?.name} required />
      <Select
        name="kind"
        label="Type"
        defaultValue={org?.kind ?? 'prospect'}
        options={ORGANISATION_KINDS.map((k) => ({ value: k, label: label(k) }))}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput
          name="website"
          label="Website"
          type="url"
          defaultValue={org?.website}
          hint="https://..."
        />
        <TextInput name="sector" label="Sector" defaultValue={org?.sector} />
        <TextInput name="email" label="Email" type="email" defaultValue={org?.email} />
        <TextInput name="phone" label="Phone" type="tel" defaultValue={org?.phone} />
      </div>
      <TextArea name="address" label="Address" defaultValue={org?.address} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput name="postcode" label="Postcode" defaultValue={org?.postcode} />
        <TextInput
          name="company_number"
          label="Companies House number"
          defaultValue={org?.company_number}
        />
      </div>
      <TextInput
        name="folder_url"
        label="Client folder"
        type="url"
        defaultValue={org?.folder_url}
        hint="The client's folder in Google Drive (or another store): paste the full https:// link"
      />
      <Checkbox
        name="no_recording"
        label="Don’t record"
        defaultChecked={org?.no_recording ?? false}
        hint="No meeting transcripts for meetings linked to this company (for example, the client has asked, or the contract forbids recording)."
      />
      <SubmitButton>{org ? 'Save changes' : 'Add company'}</SubmitButton>
    </ActionForm>
  );
}
