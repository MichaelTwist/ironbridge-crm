import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ActionForm, Select, SubmitButton, TextArea, TextInput } from '@/components/ActionForm';
import { Badge, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { loadRegisters } from '@/lib/data/registers';
import { opportunityPriority, processWasteGbpYear } from '@/lib/discovery';
import {
  label,
  OPPORTUNITY_STATUSES,
  PROCESS_STATUSES,
  RAGS,
  TRIAL_DECISIONS,
} from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate, londonDate } from '@/lib/time';
import { addRegisterRow, deleteRegisterRow, setRegisterStatus } from './actions';
import { createMap } from '@/app/(app)/maps/actions';
import { canWriteIn } from '@/lib/auth/session';
import { ClientTabs } from '@/components/RecordTabs';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ added?: string }>;
};

export const metadata = { title: 'Registers · IronBridge HQ' };

const gbp = (v: number | null) =>
  v === null
    ? ''
    : new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP',
        maximumFractionDigits: 0,
      }).format(v);
const RAG_TONE: Record<string, string> = { red: 'deadline', amber: 'proposed', green: 'green' };

export default async function RegistersPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { added } = await searchParams;
  const session = await requireSession(`/organisations/${id}/registers`);
  const supabase = await supabaseServer();
  const org = must(
    await supabase.from('organisation').select('id, name').eq('id', id).maybeSingle(),
    'organisation',
  );
  if (!org) notFound();
  const [r, engagementsRes] = await Promise.all([
    loadRegisters(id),
    supabase.from('engagement').select('id, ref, title').eq('organisation_id', id).order('ref'),
  ]);
  const engagementOptions = must(engagementsRes, 'engagements').map((e) => ({
    value: e.id,
    label: `${e.ref} ${e.title}`,
  }));
  const w = session.canWrite;
  const today = londonDate(new Date().toISOString());

  const statusForm = (register: string, rowId: string, value: string, values: readonly string[]) =>
    w ? (
      <form action={setRegisterStatus} className="flex items-center gap-1">
        <input type="hidden" name="organisation_id" value={id} />
        <input type="hidden" name="register" value={register} />
        <input type="hidden" name="id" value={rowId} />
        <label className="sr-only" htmlFor={`v-${rowId}`}>
          Status
        </label>
        <select
          key={value}
          id={`v-${rowId}`}
          name="value"
          defaultValue={value}
          className="min-h-9 rounded-tile border border-line bg-surface px-1 text-sm"
        >
          {values.map((v) => (
            <option key={v} value={v}>
              {label(v)}
            </option>
          ))}
        </select>
        <button type="submit" className="min-h-9 px-1 text-sm text-network underline">
          Set
        </button>
      </form>
    ) : (
      label(value)
    );
  const removeForm = (register: string, rowId: string) =>
    w && (
      <form action={deleteRegisterRow}>
        <input type="hidden" name="organisation_id" value={id} />
        <input type="hidden" name="register" value={register} />
        <input type="hidden" name="id" value={rowId} />
        <button type="submit" className="min-h-9 text-sm text-muted underline">
          Remove
        </button>
      </form>
    );
  const addForm = (register: string, title: string, fields: ReactNode) =>
    w && (
      <details className="mt-4" open={added === register ? false : undefined}>
        <summary className="cursor-pointer text-sm font-medium text-network">{title}</summary>
        <ActionForm action={addRegisterRow} className="mt-3 max-w-2xl space-y-4">
          <input type="hidden" name="organisation_id" value={id} />
          <input type="hidden" name="register" value={register} />
          {fields}
          <SubmitButton>Add</SubmitButton>
        </ActionForm>
      </details>
    );
  const table = (head: string[], rows: ReactNode) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="text-left text-xs text-muted uppercase">
          <tr>
            {head.map((h) => (
              <th key={h} className="py-2 pr-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line align-top">{rows}</tbody>
      </table>
    </div>
  );

  const totalWaste = r.processes.reduce((s, p) => s + (processWasteGbpYear(p) ?? 0), 0);
  const saved = r.trials
    .filter((t) => t.decision === 'embed')
    .reduce((s, t) => s + (t.gbp_saved_month ?? 0), 0);
  // A published "to be" process map counts as a saving too (decision T33, open with Mike).
  const mapSaved = r.processes.reduce((s, p) => s + (p.map_saving_gbp_year ?? 0), 0) / 12;
  const seesMaps = session.modules.delivery !== 'none';
  const writesMaps = canWriteIn(session, 'delivery');
  const mapsFor = (processId: string) => r.maps.filter((m) => m.process_id === processId);
  const processName = new Map(r.processes.map((p) => [p.id, p.name]));
  const oppName = new Map(r.opportunities.map((o) => [o.id, o.title]));
  const rankedOpps = [...r.opportunities].sort(
    (a, b) => (opportunityPriority(b) ?? -1) - (opportunityPriority(a) ?? -1),
  );

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/organisations">
          Companies
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/organisations/${id}`}>
          {org.name}
        </Link>
      </nav>
      <PageHeader title={`Registers: ${org.name}`} />
      <ClientTabs id={id} current="registers" />
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ['Waste found', `${gbp(totalWaste)} per year`],
          [
            'Compliance',
            `${r.compliance.filter((c) => c.rag === 'red').length} red · ${
              r.compliance.filter((c) => c.rag === 'amber').length
            } amber`,
          ],
          ['AI ideas', String(r.opportunities.filter((o) => o.status !== 'dropped').length)],
          ['Saved (embedded)', `${gbp(saved + mapSaved)} a month`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-panel border border-line bg-surface p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">{k}</p>
            <p className="mt-1 font-display text-lg font-semibold">{v}</p>
          </div>
        ))}
      </div>
      <div className="space-y-6">
        <section id="client_process">
          <Panel title="Processes">
            {r.processes.length === 0 ? (
              <Empty>No processes mapped yet.</Empty>
            ) : (
              table(
                [
                  'Process',
                  'Owner',
                  'Hours/month',
                  '£/hour',
                  'Waste',
                  'Waste £/year',
                  'Status',
                  ...(seesMaps ? ['Map'] : []),
                  '',
                ],
                r.processes.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-2">
                      {p.document_url ? (
                        <a
                          className={linkClass}
                          href={p.document_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {p.name}
                        </a>
                      ) : (
                        p.name
                      )}
                      {p.description && <p className="text-xs text-muted">{p.description}</p>}
                    </td>
                    <td className="py-2 pr-2">{p.owner_name}</td>
                    <td className="py-2 pr-2 tabular-nums">{p.hours_per_month ?? ''}</td>
                    <td className="py-2 pr-2 tabular-nums">{gbp(p.cost_per_hour_gbp)}</td>
                    <td className="py-2 pr-2 tabular-nums">
                      {p.waste_percent === null ? '' : `${p.waste_percent}%`}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">{gbp(processWasteGbpYear(p))}</td>
                    <td className="py-2 pr-2">
                      {statusForm('client_process', p.id, p.status, PROCESS_STATUSES)}
                    </td>
                    {seesMaps && (
                      <td className="py-2 pr-2">
                        {mapsFor(p.id).map((m) => (
                          <Link key={m.id} className={`${linkClass} block`} href={`/maps/${m.id}`}>
                            {m.kind === 'to_be' ? 'To be' : 'As is'} ({label(m.status)})
                          </Link>
                        ))}
                        {mapsFor(p.id).length === 0 && writesMaps && (
                          <form
                            action={createMap.bind(null, p.id, `/organisations/${id}/registers`)}
                          >
                            <button
                              type="submit"
                              className="min-h-9 text-sm text-network underline"
                            >
                              Make a map
                            </button>
                          </form>
                        )}
                      </td>
                    )}
                    <td className="py-2">{removeForm('client_process', p.id)}</td>
                  </tr>
                )),
              )
            )}
            {addForm(
              'client_process',
              'Add a process',
              <>
                <TextInput name="name" label="Process" required />
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextInput name="hours_per_month" label="Hours a month" />
                  <TextInput name="cost_per_hour_gbp" label="Cost an hour (£)" />
                  <TextInput
                    name="waste_percent"
                    label="Waste (%)"
                    hint="Time that adds no value"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput name="owner_name" label="Owner" />
                  <Select
                    name="engagement_id"
                    label="Engagement"
                    blank="None"
                    options={engagementOptions}
                  />
                </div>
                <TextInput name="document_url" label="Link to the write-up" type="url" />
                <TextArea name="description" label="Notes" />
              </>,
            )}
          </Panel>
        </section>

        <section id="client_compliance_item">
          <Panel title="Compliance">
            {r.compliance.length === 0 ? (
              <Empty>No compliance findings yet.</Empty>
            ) : (
              table(
                ['Finding', 'Area', 'Rating', 'Due', 'Owner', ''],
                r.compliance.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-2">
                      <Badge tone={RAG_TONE[c.rag] ?? 'other'}>{label(c.rag)}</Badge> {c.title}
                      {c.note && <p className="text-xs text-muted">{c.note}</p>}
                    </td>
                    <td className="py-2 pr-2">{c.area}</td>
                    <td className="py-2 pr-2">
                      {statusForm('client_compliance_item', c.id, c.rag, RAGS)}
                    </td>
                    <td
                      className={`py-2 pr-2 whitespace-nowrap ${
                        c.due_on && c.due_on < today && c.rag !== 'green' ? 'text-iron' : ''
                      }`}
                    >
                      {c.due_on && formatPlainDate(c.due_on)}
                    </td>
                    <td className="py-2 pr-2">{c.owner_name}</td>
                    <td className="py-2">{removeForm('client_compliance_item', c.id)}</td>
                  </tr>
                )),
              )
            )}
            {addForm(
              'client_compliance_item',
              'Add a finding',
              <>
                <TextInput name="title" label="Finding" required />
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextInput name="area" label="Area" hint="e.g. UK GDPR, Cyber, AI use" />
                  <Select
                    name="rag"
                    label="Rating"
                    defaultValue="amber"
                    options={RAGS.map((v) => ({ value: v, label: label(v) }))}
                  />
                  <TextInput name="due_on" label="Due" type="date" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextInput name="owner_name" label="Owner" />
                  <Select
                    name="engagement_id"
                    label="Engagement"
                    blank="None"
                    options={engagementOptions}
                  />
                </div>
                <TextArea name="note" label="Notes" />
              </>,
            )}
          </Panel>
        </section>

        <section id="ai_opportunity">
          <Panel title="AI opportunities">
            {r.opportunities.length === 0 ? (
              <Empty>No ideas yet.</Empty>
            ) : (
              table(
                ['Idea', 'Process', 'Value/year', 'Effort', 'Risk', 'Priority', 'Status', ''],
                rankedOpps.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2 pr-2">
                      {o.title}
                      {o.description && <p className="text-xs text-muted">{o.description}</p>}
                    </td>
                    <td className="py-2 pr-2">
                      {o.process_id ? processName.get(o.process_id) : ''}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">{gbp(o.value_gbp_year)}</td>
                    <td className="py-2 pr-2 tabular-nums">{o.effort ?? ''}</td>
                    <td className="py-2 pr-2 tabular-nums">{o.risk ?? ''}</td>
                    <td className="py-2 pr-2 tabular-nums">{gbp(opportunityPriority(o))}</td>
                    <td className="py-2 pr-2">
                      {statusForm('ai_opportunity', o.id, o.status, OPPORTUNITY_STATUSES)}
                    </td>
                    <td className="py-2">{removeForm('ai_opportunity', o.id)}</td>
                  </tr>
                )),
              )
            )}
            <p className="mt-2 text-xs text-muted">
              Priority is the value per year divided by effort plus risk (each scored 1 to 5): the
              higher, the better the idea for the effort.
            </p>
            {addForm(
              'ai_opportunity',
              'Add an idea',
              <>
                <TextInput name="title" label="Idea" required />
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextInput name="value_gbp_year" label="Value per year (£)" />
                  <TextInput name="effort" label="Effort (1-5)" />
                  <TextInput name="risk" label="Risk (1-5)" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    name="process_id"
                    label="Process"
                    blank="None"
                    options={r.processes.map((p) => ({ value: p.id, label: p.name }))}
                  />
                  <Select
                    name="engagement_id"
                    label="Engagement"
                    blank="None"
                    options={engagementOptions}
                  />
                </div>
                <TextArea name="description" label="Notes" />
              </>,
            )}
          </Panel>
        </section>

        <section id="trial_result">
          <Panel title="Trial results">
            {r.trials.length === 0 ? (
              <Empty>No trials measured yet.</Empty>
            ) : (
              table(
                ['Trial', 'Idea', 'Measured', 'Hours saved/month', '£ saved/month', 'Decision', ''],
                r.trials.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-2">
                      {t.title}
                      {t.note && <p className="text-xs text-muted">{t.note}</p>}
                    </td>
                    <td className="py-2 pr-2">
                      {t.opportunity_id ? oppName.get(t.opportunity_id) : ''}
                    </td>
                    <td className="py-2 pr-2 whitespace-nowrap">
                      {formatPlainDate(t.measured_on)}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">{t.hours_saved_month ?? ''}</td>
                    <td className="py-2 pr-2 tabular-nums">{gbp(t.gbp_saved_month)}</td>
                    <td className="py-2 pr-2">
                      {statusForm('trial_result', t.id, t.decision, TRIAL_DECISIONS)}
                    </td>
                    <td className="py-2">{removeForm('trial_result', t.id)}</td>
                  </tr>
                )),
              )
            )}
            {addForm(
              'trial_result',
              'Add a result',
              <>
                <TextInput name="title" label="Trial" required />
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextInput
                    name="measured_on"
                    label="Measured on"
                    type="date"
                    defaultValue={today}
                    required
                  />
                  <TextInput name="hours_saved_month" label="Hours saved a month" />
                  <TextInput name="gbp_saved_month" label="£ saved a month" />
                </div>
                <Select
                  name="opportunity_id"
                  label="Idea"
                  blank="None"
                  options={r.opportunities.map((o) => ({ value: o.id, label: o.title }))}
                />
                <TextArea name="note" label="Notes" />
              </>,
            )}
          </Panel>
        </section>
      </div>
    </>
  );
}
