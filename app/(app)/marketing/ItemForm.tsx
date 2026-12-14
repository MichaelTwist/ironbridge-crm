import { ActionForm, Select, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import type { Database } from '@/lib/database.types';
import { ITEM_CHANNELS, ITEM_KINDS, ITEM_STATUSES } from '@/lib/marketing-plan';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { saveItem } from './actions';

type Item = Database['public']['Tables']['marketing_item']['Row'];
const opts = (list: readonly string[]) => list.map((v) => ({ value: v, label: label(v) }));

export async function ItemForm({
  planId,
  item,
  nextRef,
}: {
  planId: string;
  item?: Item;
  nextRef?: string;
}) {
  const supabase = await supabaseServer();
  const [{ data: users }, { data: campaigns }] = await Promise.all([
    supabase.from('app_user').select('id, display_name').order('display_name'),
    supabase
      .from('campaign')
      .select('id, name')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);
  return (
    <ActionForm action={saveItem} className="max-w-3xl space-y-4">
      <input type="hidden" name="plan_id" value={planId} />
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_3fr]">
        <TextInput name="ref" label="Ref" defaultValue={item?.ref ?? nextRef} required />
        <TextInput name="title" label="Title" defaultValue={item?.title} required />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextInput
          name="workstream"
          label="Workstream"
          defaultValue={item?.workstream}
          hint="e.g. Website, LinkedIn, Events"
        />
        <Select
          name="kind"
          label="Type"
          options={opts(ITEM_KINDS)}
          defaultValue={item?.kind ?? 'task'}
        />
        <Select
          name="channel"
          label="Channel"
          blank="None"
          options={opts(ITEM_CHANNELS)}
          defaultValue={item?.channel ?? ''}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextInput name="start_on" label="Start" type="date" defaultValue={item?.start_on} />
        <TextInput name="due_on" label="Due" type="date" defaultValue={item?.due_on} />
        <Select
          name="status"
          label="Status"
          options={opts(ITEM_STATUSES)}
          defaultValue={item?.status ?? 'planned'}
        />
      </div>
      <Select
        name="owner_id"
        label="Owner"
        blank={item?.owner_name ? `Not a CRM user (${item.owner_name})` : 'No owner'}
        options={(users ?? []).map((u) => ({ value: u.id, label: u.display_name }))}
        defaultValue={item?.owner_id ?? ''}
      />
      <Select
        name="campaign_id"
        label="Campaign"
        blank="Not linked"
        options={(campaigns ?? []).map((c) => ({ value: c.id, label: c.name }))}
        defaultValue={item?.campaign_id ?? ''}
      />
      <TextArea name="notes" label="Notes" defaultValue={item?.notes} rows={5} />
      <TextInput
        name="link_url"
        label="Link"
        type="url"
        defaultValue={item?.link_url}
        hint="A brief, draft or file (https://...)"
      />
      <SubmitButton>{item ? 'Save activity' : 'Add activity'}</SubmitButton>
    </ActionForm>
  );
}
