'use client';

import { ActionForm, Checkbox, FieldError, SubmitButton } from '@/components/ActionForm';
import { sendCampaign } from '../actions';

export function SendForm({ id, count }: { id: string; count: number }) {
  return (
    <ActionForm action={sendCampaign} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Checkbox
        name="confirm"
        label={`I've checked the preview. Send it to ${count} ${count === 1 ? 'person' : 'people'} now.`}
        hint="Once sent, a campaign can't be changed or unsent."
      />
      <FieldError name="confirm" />
      <SubmitButton>Send now</SubmitButton>
    </ActionForm>
  );
}
