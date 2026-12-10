-- Tenant, users and roles. One tenant today (IronBridge Applied Solutions), but every table is
-- keyed on tenant_id so the rules and tests are the same as a multi-tenant system.
--
-- Roles (docs/02 §4), held for the whole tenant:
--   admin    everything, including granting and revoking roles
--   member   reads and writes CRM records
--   viewer   reads only
-- A grant or a revoke is a row in role_assignment: append-only and audited.

create table public.tenant (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,60}$'),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (tenant_id = id),
  unique (tenant_id, id)
);
alter table public.tenant
  add constraint tenant_tenant_id_fkey foreign key (tenant_id) references public.tenant (id);
comment on table public.tenant is 'The organisation using the CRM. Users see only their own tenant.';

alter table public.audit_event
  add constraint audit_event_tenant_id_fkey foreign key (tenant_id) references public.tenant (id);

-- A person who can sign in. The row is created when they are invited (a server path, see
-- docs/HOSTING-RUNBOOK.md); its id is their auth user id.
create table public.app_user (
  id uuid primary key references auth.users (id) on delete cascade,
  tenant_id uuid not null references public.tenant (id),
  display_name text not null check (char_length(display_name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id)
);
comment on table public.app_user is 'People who can sign in. data_class: personal.';

create table public.role_assignment (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  kind text not null check (kind in ('grant', 'revoke')),
  user_id uuid not null,
  role text check (role in ('admin', 'member', 'viewer')),
  revokes_id uuid,
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, user_id) references public.app_user (tenant_id, id),
  foreign key (tenant_id, revokes_id) references public.role_assignment (tenant_id, id),
  constraint role_assignment_shape check (
    (kind = 'grant' and role is not null and revokes_id is null)
    or (kind = 'revoke' and role is null and revokes_id is not null)
  )
);
create index role_assignment_user_idx on public.role_assignment (tenant_id, user_id);
comment on table public.role_assignment is
  'Append-only role grants and revokes. A grant is active until a revoke row names it.';

-- The caller's active role: the strongest grant not yet revoked. Null when signed out, before
-- two-factor sign-in, or with no grant. Security definer so it can read role_assignment inside
-- the policies on that same table; it only ever looks at the caller's own rows.
create function app.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select g.role
  from public.role_assignment g
  where g.tenant_id = app.tenant_id()
    and g.user_id = auth.uid()
    and g.kind = 'grant'
    and not exists (
      select 1 from public.role_assignment r
      where r.tenant_id = g.tenant_id and r.kind = 'revoke' and r.revokes_id = g.id
    )
  order by case g.role when 'admin' then 1 when 'member' then 2 else 3 end
  limit 1
$$;

create function app.can_write()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(app.my_role() in ('admin', 'member'), false)
$$;

create function app.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(app.my_role() = 'admin', false)
$$;

grant execute on function app.my_role() to authenticated, service_role;
grant execute on function app.can_write() to authenticated, service_role;
grant execute on function app.is_admin() to authenticated, service_role;

-- What the app shows about the signed-in user: their role, for hiding buttons they can't use.
-- The database enforces the same rules whatever the app shows.
create function public.my_access()
returns table (user_id uuid, tenant_id uuid, role text)
language sql
stable
security invoker
set search_path = ''
as $$
  select auth.uid(), app.tenant_id(), app.my_role()
  where app.tenant_id() is not null
$$;
grant execute on function public.my_access() to authenticated;

-- A revoke must name an active grant of the same tenant; nobody can revoke their own admin role
-- (so the tenant can't be left with no admin by accident).
create function app.check_role_assignment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target public.role_assignment;
begin
  if new.kind = 'revoke' then
    select * into target from public.role_assignment
      where tenant_id = new.tenant_id and id = new.revokes_id;
    if target.kind is distinct from 'grant' or target.user_id <> new.user_id then
      raise exception 'a revoke must name a grant for the same person' using errcode = '23514';
    end if;
    if exists (select 1 from public.role_assignment
               where tenant_id = new.tenant_id and kind = 'revoke' and revokes_id = new.revokes_id) then
      raise exception 'that grant is already revoked' using errcode = '23514';
    end if;
    if auth.uid() is not null and new.user_id = auth.uid() and target.role = 'admin' then
      raise exception 'you can''t revoke your own admin role' using errcode = '42501';
    end if;
  end if;
  return new;
end
$$;

select app.apply_spine_rules('public.tenant', 'tenant');
select app.apply_spine_rules('public.app_user', 'admin');
select app.apply_spine_rules('public.role_assignment', 'append_only');

create trigger check_role_assignment before insert on public.role_assignment
  for each row execute function app.check_role_assignment();

-- Only an admin grants or revokes roles.
create policy role_assignment_insert_admin on public.role_assignment
  for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and (select app.is_admin()));

-- A person's sign-in link and tenant are set at onboarding and can't be moved by a user.
create function app.guard_app_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select (u.raw_app_meta_data ->> 'tenant_id')::uuid from auth.users u where u.id = new.id)
     is distinct from new.tenant_id then
    raise exception 'a user can only belong to the tenant in their sign-in settings'
      using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger guard_app_user before insert or update on public.app_user
  for each row execute function app.guard_app_user();
