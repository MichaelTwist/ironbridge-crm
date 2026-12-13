import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Checkbox, SubmitButton, TextInput } from '@/components/ActionForm';
import { linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { supabaseServer } from '@/lib/supabase/server';
import { addNonWorkingDay, deleteNonWorkingDay, saveAlertSettings } from './actions';
import { formatPlainDate, londonDate } from '@/lib/time';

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
    .select('alert_email, whatsapp_number, email_on, whatsapp_on, report_email_on')
    .maybeSingle();
  const today = londonDate(new Date().toISOString());
  const { data: days } = await supabase
    .from('non_working_day')
    .select('id, day, name')
    .gte('day', `${today.slice(0, 4)}-01-01`)
    .order('day');

  return (
    <>
      <PageHeader title="Settings" />
      <div className="mb-6">
        <Panel title="Delivery framework">
          <p className="max-w-2xl text-sm text-muted">
            The stages every client job follows, their gate checklists and standard tasks.{' '}
            <Link className={linkClass} href="/settings/framework">
              Change the framework
            </Link>
          </p>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            The questions asked in discovery sessions, which make the Bridge Score.{' '}
            <Link className={linkClass} href="/settings/discovery">
              Change the discovery questions
            </Link>
          </p>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Company and bank details for quotes and invoices, VAT, the accounting system and expense
            categories.{' '}
            <Link className={linkClass} href="/settings/books">
              Change the book settings
            </Link>
          </p>
        </Panel>
      </div>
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
          <Checkbox
            name="report_email_on"
            label="Email me the progress report every Monday at 7am"
            defaultChecked={s?.report_email_on ?? true}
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
      <div id="working-days" className="mt-6">
        <Panel title="Bank holidays and closures">
          <p className="mb-4 max-w-2xl text-sm text-muted">
            Programmes skip weekends and these days when working out dates. England and Wales bank
            holidays are filled in for you; add your own closures, such as a Christmas shutdown.
          </p>
          <ul className="mb-4 divide-y divide-line text-sm">
            {(days ?? []).map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-1.5">
                <span>
                  <span className="inline-block w-32 tabular-nums">{formatPlainDate(d.day)}</span>
                  {d.name}
                </span>
                <form action={deleteNonWorkingDay}>
                  <input type="hidden" name="id" value={d.id} />
                  <button type="submit" className="min-h-9 text-muted underline underline-offset-4">
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <ActionForm
            action={addNonWorkingDay}
            className="grid max-w-2xl gap-4 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
          >
            <TextInput name="day" label="Date" type="date" required />
            <TextInput name="name" label="Name" required />
            <SubmitButton>Add day</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
