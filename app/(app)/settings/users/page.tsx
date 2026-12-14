import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Select, SubmitButton } from '@/components/ActionForm';
import { SettingsTabs } from '@/components/RecordTabs';
import { Badge, linkClass, PageHeader, Panel } from '@/components/ui';
import {
  ceiling,
  LEVEL_NAMES,
  MODULE_NAMES,
  TEMPLATES,
  type AccessLevel,
  type AccessModule,
  type Role,
} from '@/lib/access';
import { ACCESS_LEVELS, ACCESS_MODULES, requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { label } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { saveAccess } from './actions';

type Props = { searchParams: Promise<{ saved?: string }> };

export const metadata = { title: 'Users and access · IronBridge HQ' };

type Person = {
  id: string;
  name: string;
  email: string;
  role: Role | null;
  levels: Record<AccessModule, AccessLevel>;
};

export default async function UsersPage({ searchParams }: Props) {
  const session = await requireSession('/settings/users');
  if (session.role !== 'admin') redirect('/home');
  const { saved } = await searchParams;
  const supabase = await supabaseServer();
  const rows = must(await supabase.rpc('team_access'), 'team');
  const people = new Map<string, Person>();
  for (const r of rows) {
    const p = people.get(r.user_id) ?? {
      id: r.user_id,
      name: r.display_name,
      email: r.email,
      role: (r.role as Role | null) ?? null,
      levels: { crm: 'none', delivery: 'none', books: 'none', marketing: 'none' },
    };
    p.levels[r.module as AccessModule] = r.level as AccessLevel;
    people.set(r.user_id, p);
  }
  const roleOptions = (['admin', 'member', 'viewer'] as const).map((r) => ({
    value: r,
    label: label(r),
  }));
  const levelOptions = ACCESS_LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }));

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/settings">
          Settings
        </Link>
      </nav>
      <PageHeader title="Users and access" />
      <SettingsTabs current="users" />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Access saved.
        </p>
      )}
      <p className="mb-6 max-w-prose text-sm text-muted">
        Each person has a role for the whole of HQ, and a level in each module. Companies, contacts
        and the diary are shared by every module. A level can never go above the role: a viewer only
        ever views, and an admin manages everything. Every change is kept in the audit trail.
      </p>
      <div className="space-y-6">
        {[...people.values()].map((p) => (
          <Panel key={p.id} title={p.name}>
            <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
              {p.email}
              {p.id === session.userId && <Badge tone="other">You</Badge>}
            </p>
            <ActionForm action={saveAccess} className="space-y-4">
              <input type="hidden" name="user_id" value={p.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select name="role" label="Role" options={roleOptions} defaultValue={p.role} />
                <Select
                  name="template"
                  label="Start from a template"
                  blank="Keep the levels below"
                  options={TEMPLATES.map((t) => ({ value: t.key, label: t.name }))}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                {ACCESS_MODULES.map((m) => (
                  <Select
                    key={m}
                    name={m}
                    label={MODULE_NAMES[m]}
                    options={levelOptions}
                    defaultValue={p.levels[m]}
                  />
                ))}
              </div>
              {p.role && ceiling(p.role) !== 'manage' && (
                <p className="text-xs text-muted">
                  As {label(p.role).toLowerCase()}, the most {p.name.split(' ')[0]} can have in any
                  module is {LEVEL_NAMES[ceiling(p.role)].toLowerCase()}.
                </p>
              )}
              <SubmitButton>Save access</SubmitButton>
            </ActionForm>
          </Panel>
        ))}
        <Panel title="Adding someone new">
          <p className="max-w-prose text-sm">
            New people are still added in Supabase for now, because creating a sign-in needs a key
            HQ never holds. Ask Claude to add someone and it will walk you through it. Once
            they&apos;re added, they appear here and you set their access.
          </p>
        </Panel>
      </div>
    </>
  );
}
