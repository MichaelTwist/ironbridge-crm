'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWriter } from '@/lib/auth/session';
import { dbErrorState, isUuid } from '@/lib/data/db';
import {
  clientProcessSchema,
  complianceItemSchema,
  fieldErrors,
  formObject,
  OPPORTUNITY_STATUSES,
  opportunitySchema,
  PROCESS_STATUSES,
  RAGS,
  TRIAL_DECISIONS,
  trialResultSchema,
  type FormState,
} from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const REGISTERS = {
  client_process: { schema: clientProcessSchema, field: 'status', values: PROCESS_STATUSES },
  client_compliance_item: { schema: complianceItemSchema, field: 'rag', values: RAGS },
  ai_opportunity: { schema: opportunitySchema, field: 'status', values: OPPORTUNITY_STATUSES },
  trial_result: { schema: trialResultSchema, field: 'decision', values: TRIAL_DECISIONS },
} as const;
type Register = keyof typeof REGISTERS;
const isRegister = (v: unknown): v is Register => typeof v === 'string' && v in REGISTERS;

/** Adds a row to one of a client's registers. */
export async function addRegisterRow(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  const organisationId = raw.organisation_id;
  const register = raw.register;
  if (!isUuid(organisationId) || !isRegister(register))
    return { error: 'That register no longer exists.' };
  const parsed = REGISTERS[register].schema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error, raw);
  const supabase = await supabaseServer();
  const { error } = await supabase.from(register).insert({
    ...parsed.data,
    tenant_id: session.tenantId,
    organisation_id: organisationId,
  } as never);
  if (error) return { ...dbErrorState(error, 'register'), values: raw };
  revalidatePath(`/organisations/${organisationId}`, 'layout');
  redirect(`/organisations/${organisationId}/registers?added=${register}#${register}`);
}

/** Changes a row's status, rating or decision. */
export async function setRegisterStatus(formData: FormData) {
  await requireWriter();
  const organisationId = formData.get('organisation_id');
  const register = formData.get('register');
  const id = formData.get('id');
  const value = formData.get('value');
  if (!isUuid(organisationId) || !isRegister(register) || !isUuid(id)) return;
  const r = REGISTERS[register];
  if (!(r.values as readonly unknown[]).includes(value)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from(register)
    .update({ [r.field]: value } as never)
    .eq('id', id);
  if (error) throw new Error(`Could not save the change (${error.code})`);
  revalidatePath(`/organisations/${organisationId}`, 'layout');
}

export async function deleteRegisterRow(formData: FormData) {
  await requireWriter();
  const organisationId = formData.get('organisation_id');
  const register = formData.get('register');
  const id = formData.get('id');
  if (!isUuid(organisationId) || !isRegister(register) || !isUuid(id)) return;
  const supabase = await supabaseServer();
  const { error } = await supabase.from(register).delete().eq('id', id);
  if (error) throw new Error(`Could not remove the row (${error.code})`);
  revalidatePath(`/organisations/${organisationId}`, 'layout');
}
