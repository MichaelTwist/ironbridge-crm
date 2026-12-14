/** Access per module: the ready-made templates on the Users screen. Pure, unit-tested. */

export type AccessModule = 'crm' | 'delivery' | 'books' | 'marketing';
export type AccessLevel = 'none' | 'view' | 'edit' | 'manage';
export type Role = 'admin' | 'member' | 'viewer';

export const MODULE_NAMES: Record<AccessModule, string> = {
  crm: 'CRM',
  delivery: 'Delivery',
  books: 'Books',
  marketing: 'Marketing',
};

export const LEVEL_NAMES: Record<AccessLevel, string> = {
  none: 'No access',
  view: 'View',
  edit: 'Edit',
  manage: 'Manage',
};

export type Template = {
  key: string;
  name: string;
  role: Role;
  levels: Record<AccessModule, AccessLevel>;
};

/** Starting points from the HQ proposal; every level can still be changed one by one. */
export const TEMPLATES: Template[] = [
  {
    key: 'owner',
    name: 'Owner',
    role: 'admin',
    levels: { crm: 'manage', delivery: 'manage', books: 'manage', marketing: 'manage' },
  },
  {
    key: 'consultant',
    name: 'Consultant or associate',
    role: 'member',
    levels: { crm: 'view', delivery: 'edit', books: 'none', marketing: 'none' },
  },
  {
    key: 'sales',
    name: 'Sales and marketing',
    role: 'member',
    levels: { crm: 'edit', delivery: 'view', books: 'none', marketing: 'edit' },
  },
  {
    key: 'bookkeeper',
    name: 'Bookkeeper or accountant',
    role: 'member',
    levels: { crm: 'view', delivery: 'none', books: 'edit', marketing: 'none' },
  },
  {
    key: 'auditor',
    name: 'Auditor',
    role: 'viewer',
    levels: { crm: 'none', delivery: 'view', books: 'none', marketing: 'none' },
  },
];

const RANK: Record<AccessLevel, number> = { none: 0, view: 1, edit: 2, manage: 3 };

/** The most a role allows; the database caps levels the same way (app.module_level_for). */
export function ceiling(role: Role | null): AccessLevel {
  return role === 'admin'
    ? 'manage'
    : role === 'member'
      ? 'edit'
      : role === 'viewer'
        ? 'view'
        : 'none';
}

/** The level that will actually apply: the chosen one, capped by the role; admins manage all. */
export function effectiveLevel(role: Role | null, chosen: AccessLevel): AccessLevel {
  const top = ceiling(role);
  if (top === 'manage') return 'manage';
  return RANK[chosen] < RANK[top] ? chosen : top;
}
