import { ActionForm, Checkbox, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import type { Database } from '@/lib/database.types';
import { organisationOptions } from '@/lib/data/options';
import { label, LAWFUL_BASES } from '@/lib/schemas';
import { saveContact } from './actions';

type Contact = Database['public']['Tables']['contact']['Row'];

export async function ContactForm({
  contact,
  organisationId,
}: {
  contact?: Contact;
  organisationId?: string | null;
}) {
  const orgs = await organisationOptions();
  return (
    <ActionForm action={saveContact} className="max-w-2xl space-y-4">
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput
          name="first_name"
          label="First name"
          defaultValue={contact?.first_name}
          required
          autoComplete="off"
        />
        <TextInput name="last_name" label="Last name" defaultValue={contact?.last_name} required />
      </div>
      <Select
        name="organisation_id"
        label="Organisation"
        blank="No organisation"
        options={orgs}
        defaultValue={contact?.organisation_id ?? organisationId ?? ''}
      />
      <TextInput name="job_title" label="Job title" defaultValue={contact?.job_title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput name="email" label="Email" type="email" defaultValue={contact?.email} />
        <TextInput name="phone" label="Phone" type="tel" defaultValue={contact?.phone} />
        <TextInput name="mobile" label="Mobile" type="tel" defaultValue={contact?.mobile} />
        <TextInput
          name="linkedin_url"
          label="LinkedIn"
          type="url"
          defaultValue={contact?.linkedin_url}
          hint="https://www.linkedin.com/in/..."
        />
      </div>
      <TextInput
        name="source"
        label="How we met"
        defaultValue={contact?.source}
        hint="e.g. referral from…, event, website"
      />
      <fieldset className="space-y-4 rounded-tile border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Data protection</legend>
        <Select
          name="lawful_basis"
          label="Why we hold their details"
          defaultValue={contact?.lawful_basis ?? 'legitimate_interests'}
          options={LAWFUL_BASES.map((b) => ({ value: b, label: label(b) }))}
        />
        <TextInput
          name="consent_note"
          label="Consent or basis note"
          defaultValue={contact?.consent_note}
          hint="e.g. agreed to newsletter at event, 10 Dec 2026"
        />
        <Checkbox
          name="do_not_contact"
          label="Do not contact"
          defaultChecked={contact?.do_not_contact ?? false}
          hint="They asked not to be contacted for marketing."
        />
      </fieldset>
      <SubmitButton>{contact ? 'Save changes' : 'Add contact'}</SubmitButton>
    </ActionForm>
  );
}
