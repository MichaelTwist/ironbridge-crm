import {
  ActionForm,
  Checkbox,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from '@/components/ActionForm';
import type { Database } from '@/lib/database.types';
import { supabaseServer } from '@/lib/supabase/server';
import { saveCampaign } from './actions';

type Campaign = Database['public']['Tables']['campaign']['Row'];

export async function CampaignForm({ campaign, listId }: { campaign?: Campaign; listId?: string }) {
  const supabase = await supabaseServer();
  const { data: lists } = await supabase
    .from('mailing_list')
    .select('id, name')
    .is('archived_at', null)
    .order('name');
  return (
    <ActionForm action={saveCampaign} className="max-w-3xl space-y-4">
      {campaign && <input type="hidden" name="id" value={campaign.id} />}
      <TextInput
        name="name"
        label="Campaign name"
        defaultValue={campaign?.name}
        required
        hint="For you only, e.g. January newsletter"
      />
      <Select
        name="list_id"
        label="Send to"
        blank="Choose a mailing list"
        options={(lists ?? []).map((l) => ({ value: l.id, label: l.name }))}
        defaultValue={campaign?.list_id ?? listId ?? ''}
      />
      <TextInput name="subject" label="Subject line" defaultValue={campaign?.subject} required />
      <TextInput
        name="preheader"
        label="Preview text"
        defaultValue={campaign?.preheader}
        hint="The short line inboxes show after the subject"
      />
      <TextArea
        name="body"
        label="Message"
        defaultValue={campaign?.body}
        required
        rows={16}
        hint="Plain text. A blank line starts a new paragraph; start a line with - for a bullet; **bold**; [link text](https://...). Merge fields: {{first_name}}, {{last_name}}, {{full_name}}, {{company}}. The logo, your company footer and the unsubscribe link are added for you."
      />
      <Checkbox
        name="consent_only"
        label="Only people who gave consent"
        defaultChecked={campaign?.consent_only ?? false}
        hint="Tick this for people emailed as individuals (sole traders, partnerships or personal addresses): UK rules (PECR) need their consent. Emails to staff at limited companies can go under legitimate interests, always with an unsubscribe link."
      />
      <SubmitButton>{campaign ? 'Save draft' : 'Create draft'}</SubmitButton>
    </ActionForm>
  );
}
