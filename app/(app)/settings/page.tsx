import { redirect } from 'next/navigation';
import { ActionForm, Checkbox, SubmitButton, TextInput } from '@/components/ActionForm';
import { PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { supabaseServer } from '@/lib/supabase/server';
import { saveAlertSettings } from './actions';

export const metadata = { title: 'Settings · IronBridge CRM' };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const session = await requireSession('/settings');
  if (session.role !== 'admin') redirect('/home');
  const { saved } = await searchParams;
  const supabase = await supabaseServer();
  const { data: s } = await supabase
    .from('alert_setting')
    .select('alert_email, whatsapp_number, email_on, whatsapp_on')
    .maybeSingle();

  return (
    <>
      <PageHeader title="Settings" />
      <Panel title="New enquiry alerts">
        <p className="mb-4 max-w-2xl text-sm text-muted">
          When someone sends an enquiry from the website, the CRM emails you the full message and
          sends a WhatsApp alert with just their name and company.
        </p>
        {saved && (
          <p
            role="status"
            className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
          >
            Saved.
          </p>
        )}
        <ActionForm action={saveAlertSettings} className="max-w-2xl space-y-4">
          <TextInput
            name="alert_email"
            label="Alert email"
            type="email"
            defaultValue={s?.alert_email}
            autoComplete="email"
          />
          <Checkbox
            name="email_on"
            label="Email me new enquiries"
            defaultChecked={s?.email_on ?? true}
          />
          <TextInput
            name="whatsapp_number"
            label="WhatsApp number"
            type="tel"
            inputMode="tel"
            defaultValue={s?.whatsapp_number}
            hint="Your mobile, e.g. 07700 900123"
          />
          <Checkbox
            name="whatsapp_on"
            label="Send me a WhatsApp alert"
            defaultChecked={s?.whatsapp_on ?? true}
          />
          <SubmitButton>Save alert settings</SubmitButton>
        </ActionForm>
      </Panel>
    </>
  );
}
