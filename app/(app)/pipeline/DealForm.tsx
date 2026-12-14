import { ActionForm, Select, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { OPEN_STAGES, STAGE_NAMES, STAGE_PROBABILITY } from '@/lib/pipeline';
import type { DealRow } from '@/lib/data/pipeline';
import { saveDeal } from './actions';
import { CompanyPeople } from './CompanyPeople';

type Option = { value: string; label: string };

export function DealForm({
  deal,
  companies,
  people,
  users,
  defaults = {},
}: {
  deal?: DealRow;
  companies: Option[];
  people: (Option & { organisationId: string | null })[];
  users: Option[];
  defaults?: {
    organisationId?: string | null;
    contactId?: string | null;
    enquiryId?: string | null;
    title?: string;
  };
}) {
  return (
    <ActionForm action={saveDeal} className="max-w-2xl space-y-4">
      {deal && <input type="hidden" name="id" value={deal.id} />}
      {!deal && defaults.enquiryId && (
        <input type="hidden" name="enquiry_id" value={defaults.enquiryId} />
      )}
      <TextInput
        name="title"
        label="What you're trying to win"
        defaultValue={deal?.title ?? defaults.title}
        hint='A short name, e.g. "Process mapping and AI pilot"'
        required
      />
      <CompanyPeople
        companies={companies}
        people={people}
        organisationId={deal?.organisation_id ?? defaults.organisationId}
        contactId={deal?.contact_id ?? defaults.contactId}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          name="stage"
          label="Stage"
          defaultValue={deal && deal.stage !== 'won' && deal.stage !== 'lost' ? deal.stage : 'lead'}
          options={OPEN_STAGES.map((s) => ({
            value: s,
            label: `${STAGE_NAMES[s]} (usually ${STAGE_PROBABILITY[s]}%)`,
          }))}
        />
        <Select
          name="owner_id"
          label="Owner"
          defaultValue={deal?.owner_id}
          options={users}
          blank="Me"
        />
        <TextInput
          name="value_gbp"
          label="Value (£)"
          defaultValue={deal ? String(deal.value_gbp) : ''}
          hint="Your best guess; it can change"
        />
        <TextInput
          name="probability"
          label="Chance of winning (%)"
          defaultValue={deal?.probability?.toString()}
          hint="Leave blank to use the stage's usual chance"
        />
        <TextInput
          name="expected_close"
          label="Expected decision"
          type="date"
          defaultValue={deal?.expected_close}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextInput
          name="next_step"
          label="Next step"
          defaultValue={deal?.next_step}
          hint='e.g. "Call Ann about the proposal"'
        />
        <TextInput
          name="next_step_on"
          label="By"
          type="date"
          defaultValue={deal?.next_step_on}
        />
      </div>
      <TextArea name="notes" label="Notes" defaultValue={deal?.notes} />
      <SubmitButton>{deal ? 'Save changes' : 'Add deal'}</SubmitButton>
    </ActionForm>
  );
}
