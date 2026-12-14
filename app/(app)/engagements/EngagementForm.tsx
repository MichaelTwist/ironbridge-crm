import {
  ActionForm,
  Checkbox,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from '@/components/ActionForm';
import type { Database } from '@/lib/database.types';
import { contactOptions, organisationOptions } from '@/lib/data/options';
import { BILLING_MODES, ENGAGEMENT_STATUSES, label } from '@/lib/schemas';
import { saveEngagement } from './actions';

type Engagement = Database['public']['Tables']['engagement']['Row'];

export async function EngagementForm({
  engagement,
  organisationId,
}: {
  engagement?: Engagement;
  organisationId?: string | null;
}) {
  const [orgs, people] = await Promise.all([organisationOptions(), contactOptions()]);
  return (
    <ActionForm action={saveEngagement} className="max-w-2xl space-y-4">
      {engagement && <input type="hidden" name="id" value={engagement.id} />}
      <TextInput name="title" label="Title" defaultValue={engagement?.title} required />
      <Select
        name="organisation_id"
        label="Client"
        blank="Choose the client"
        required
        options={orgs}
        defaultValue={engagement?.organisation_id ?? organisationId ?? ''}
      />
      <Select
        name="lead_contact_id"
        filterBy="organisation_id"
        label="Lead contact"
        blank="None"
        options={people}
        defaultValue={engagement?.lead_contact_id ?? ''}
      />
      <Select
        name="status"
        label="Status"
        defaultValue={engagement?.status ?? 'proposed'}
        options={ENGAGEMENT_STATUSES.map((s) => ({ value: s, label: label(s) }))}
      />
      <Select
        name="billing_mode"
        label="How credits are used"
        defaultValue={engagement?.billing_mode ?? 'fixed'}
        options={BILLING_MODES.map((m) => ({ value: m, label: label(m) }))}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextInput
          name="start_date"
          label="Start"
          type="date"
          defaultValue={engagement?.start_date}
        />
        <TextInput name="end_date" label="End" type="date" defaultValue={engagement?.end_date} />
        <TextInput
          name="value_gbp"
          label="Value (£)"
          inputMode="decimal"
          defaultValue={engagement?.value_gbp}
        />
      </div>
      <TextArea name="summary" label="Summary" defaultValue={engagement?.summary} />
      <TextInput
        name="folder_url"
        label="Client folder link"
        type="url"
        defaultValue={engagement?.folder_url}
        hint="The engagement's folder in 07 Clients (Google Drive link)"
      />
      <Checkbox
        name="no_recording"
        label="Don’t record"
        defaultChecked={engagement?.no_recording ?? false}
        hint="No meeting transcripts for meetings linked to this engagement (for example, the client has asked, or the contract forbids recording)."
      />
      {!engagement && (
        <p className="text-sm text-muted">
          The engagement number (ENG-YYYY-NNN) is given automatically from the start year. Use it to
          name the client folder.
        </p>
      )}
      <SubmitButton>{engagement ? 'Save changes' : 'Create engagement'}</SubmitButton>
    </ActionForm>
  );
}
