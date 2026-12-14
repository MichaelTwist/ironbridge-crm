'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { ACCESS_LEVELS, ACCESS_MODULES, requireWriter } from '@/lib/auth/session';
import { TEMPLATES } from '@/lib/access';
import { isUuid } from '@/lib/data/db';
import { formObject, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';

const accessSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(['admin', 'member', 'viewer']),
  template: z.string().optional(),
  crm: z.enum(ACCESS_LEVELS as [string, ...string[]]),
  delivery: z.enum(ACCESS_LEVELS as [string, ...string[]]),
  books: z.enum(ACCESS_LEVELS as [string, ...string[]]),
  marketing: z.enum(ACCESS_LEVELS as [string, ...string[]]),
});

/**
 * Saves one person's role and module levels. Both are append-only in the database: a role change
 * revokes the old grant and adds a new one; a level change adds a row. Admins only (the database
 * refuses everyone else).
 */
export async function saveAccess(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireWriter();
  const raw = formObject(formData);
  if (session.role !== 'admin') return { error: 'Only an admin can change access.', values: raw };
  const parsed = accessSchema.safeParse(raw);
  if (!parsed.success || !isUuid(parsed.data.user_id))
    return { error: 'Choose a role and a level for each module.', values: raw };
  const input = parsed.data;
  const template = TEMPLATES.find((t) => t.key === input.template);
  const role = template?.role ?? input.role;
  const levels = template?.levels ?? {
    crm: input.crm,
    delivery: input.delivery,
    books: input.books,
    marketing: input.marketing,
  };
  if (input.user_id === session.userId && role !== 'admin')
    return { error: "You can't remove your own admin role.", values: raw };

  const supabase = await supabaseServer();
  const { data: grants, error: grantError } = await supabase
    .from('role_assignment')
    .select('id, kind, role, revokes_id')
    .eq('user_id', input.user_id);
  if (grantError) return { error: `Could not read roles (${grantError.code})`, values: raw };
  const revoked = new Set(grants.filter((g) => g.kind === 'revoke').map((g) => g.revokes_id));
  const active = grants.filter((g) => g.kind === 'grant' && !revoked.has(g.id));
  if (!(active.length === 1 && active[0]?.role === role)) {
    for (const g of active) {
      const { error } = await supabase.from('role_assignment').insert({
        tenant_id: session.tenantId,
        kind: 'revoke',
        user_id: input.user_id,
        revokes_id: g.id,
        reason: 'Changed on the Users screen',
      });
      if (error) return { error: `Could not change the role (${error.code})`, values: raw };
    }
    const { error } = await supabase.from('role_assignment').insert({
      tenant_id: session.tenantId,
      kind: 'grant',
      user_id: input.user_id,
      role,
      reason: 'Changed on the Users screen',
    });
    if (error) return { error: `Could not change the role (${error.code})`, values: raw };
  }

  const { data: current } = await supabase
    .from('module_access')
    .select('module, level, created_at')
    .eq('user_id', input.user_id)
    .order('created_at', { ascending: false });
  const latest = new Map<string, string>();
  for (const r of current ?? []) if (!latest.has(r.module)) latest.set(r.module, r.level);
  const rows = ACCESS_MODULES.filter((m) => latest.get(m) !== levels[m]).map((m) => ({
    tenant_id: session.tenantId,
    user_id: input.user_id,
    module: m,
    level: levels[m],
    reason: template ? `Template: ${template.name}` : 'Changed on the Users screen',
  }));
  if (rows.length > 0) {
    const { error } = await supabase.from('module_access').insert(rows);
    if (error) return { error: `Could not save access (${error.code})`, values: raw };
  }
  revalidatePath('/', 'layout');
  redirect('/settings/users?saved=1');
}
