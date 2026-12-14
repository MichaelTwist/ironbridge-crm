import { ActionForm, Select, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { loadBooksSetting } from '@/lib/data/books';
import { contactOptions, engagementOptions, organisationOptions } from '@/lib/data/options';
import { LineRows } from './LineEditor';
import { saveDocument } from './actions';

type Doc = {
  id: string;
  kind: string;
  organisation_id: string;
  contact_id: string | null;
  engagement_id: string | null;
  title: string | null;
  issue_date: string | null;
  valid_until: string | null;
  follow_up_on?: string | null;
  customer_reference: string | null;
  notes: string | null;
};

/**
 * A new quote, sales order or invoice with its lines, in one step; or, for one that exists, its
 * heading details (its lines are edited on its own page).
 */
export async function DocumentForm({
  kind,
  doc,
  organisationId,
  engagementId,
}: {
  kind: 'quote' | 'order' | 'invoice';
  doc?: Doc;
  organisationId?: string | null;
  engagementId?: string | null;
}) {
  const [orgs, people, engagements, settings] = await Promise.all([
    organisationOptions(),
    contactOptions(),
    engagementOptions(),
    loadBooksSetting(),
  ]);
  const creating = !doc;
  const extras = (
    <>
      {kind === 'order' && (
        <TextInput
          name="issue_date"
          label="Order date"
          type="date"
          defaultValue={doc?.issue_date}
          hint="Today if left empty"
        />
      )}
      {kind === 'quote' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            name="issue_date"
            label="Date"
            type="date"
            defaultValue={doc?.issue_date}
            hint="Today if left empty"
          />
          <TextInput
            name="valid_until"
            label="Valid until"
            type="date"
            defaultValue={doc?.valid_until}
            hint="Set from your standard period if left empty"
          />
          <TextInput
            name="follow_up_on"
            label="Follow up on"
            type="date"
            defaultValue={doc?.follow_up_on}
            hint="When to chase. A week after sending if left empty"
          />
        </div>
      )}
      <TextInput
        name="customer_reference"
        label="Client's reference"
        defaultValue={doc?.customer_reference}
        hint="Their purchase order number, if they gave one"
      />
      <TextArea
        name="notes"
        label="Notes shown on the document"
        defaultValue={doc?.notes}
        hint={kind === 'quote' ? 'Scope, assumptions and what is not included' : undefined}
      />
    </>
  );
  return (
    <ActionForm
      action={saveDocument}
      className={creating ? 'max-w-4xl space-y-4' : 'max-w-2xl space-y-4'}
    >
      {doc && <input type="hidden" name="id" value={doc.id} />}
      <input type="hidden" name="kind" value={kind} />
      <Select
        name="organisation_id"
        label="Client"
        blank="Choose the client"
        required
        options={orgs}
        defaultValue={doc?.organisation_id ?? organisationId ?? ''}
      />
      <TextInput
        name="title"
        label="Reference"
        defaultValue={doc?.title}
        hint={
          kind === 'invoice'
            ? 'Your own reference or description, e.g. "Order stage, December". The invoice number is given automatically when it is issued.'
            : `Your own reference or description, e.g. "Discovery and process mapping". The ${kind === 'quote' ? 'quote' : 'order'} number is given automatically.`
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          name="contact_id"
          filterBy="organisation_id"
          label="For the attention of"
          blank="Nobody in particular"
          options={people}
          defaultValue={doc?.contact_id ?? ''}
        />
        <Select
          name="engagement_id"
          filterBy="organisation_id"
          label="Engagement"
          blank="Not linked"
          options={engagements}
          defaultValue={doc?.engagement_id ?? engagementId ?? ''}
        />
      </div>
      {creating ? (
        <>
          <section aria-labelledby="lines-heading" className="pt-2">
            <h2 id="lines-heading" className="mb-2 font-display text-lg font-semibold">
              Lines
            </h2>
            <LineRows initial={[]} vatOn={settings.vat_registered} />
          </section>
          <details className="rounded-tile border border-line bg-surface p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              More details:{' '}
              {kind === 'quote' ? 'dates, follow-up, ' : kind === 'order' ? 'order date, ' : ''}
              client&apos;s reference and notes
            </summary>
            <div className="mt-4 space-y-4">{extras}</div>
          </details>
        </>
      ) : (
        extras
      )}
      {!doc && (
        <p className="text-sm text-muted">
          {kind === 'quote'
            ? 'The quote is numbered QUO-YYYY-NNN straight away. You can change the lines afterwards.'
            : kind === 'order'
              ? 'The sales order is numbered SO-YYYY-NNN straight away. Its lines can change until it is confirmed.'
              : 'The invoice stays a draft (no number) until an admin issues it.'}
        </p>
      )}
      <SubmitButton>
        {doc
          ? 'Save changes'
          : kind === 'quote'
            ? 'Create quote'
            : kind === 'order'
              ? 'Create sales order'
              : 'Create draft invoice'}
      </SubmitButton>
    </ActionForm>
  );
}
