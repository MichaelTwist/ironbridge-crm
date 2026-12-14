-- IronBridge HQ: access per module (docs/02 §4, decision D4 in the HQ reshape proposal).
--
-- The app is now a set of modules (CRM, Delivery, Books, Marketing). Each person keeps one role
-- for the whole tenant (admin, member, viewer) and may also have a level per module:
--   none    the module's own records are hidden (shared records such as companies stay visible)
--   view    read only
--   edit    add and change records
--   manage  edit, and reserved for the module's settings and sensitive actions later
-- With no row for a module, the level comes from the role, so nothing changes for anyone today:
-- admin = manage, member = edit, viewer = view. A row can lower a level, never lift it above the
-- role (a viewer can't be given edit). Admins always manage everything.
--
-- Client portal users (planned) are a different kind of user with no role at all, so every
-- module answers 'none' for them.
--
-- A change of level is a row in module_access: append-only and audited; the newest row wins.

create table public.module_access (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  user_id uuid not null,
  module text not null check (module in ('crm', 'delivery', 'books', 'marketing')),
  level text not null check (level in ('none', 'view', 'edit', 'manage')),
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, user_id) references public.app_user (tenant_id, id)
);
create index module_access_user_idx on public.module_access (tenant_id, user_id, module, created_at desc);
comment on table public.module_access is
  'Append-only access levels per person and module. The newest row for a person and module wins.';
select app.apply_spine_rules('public.module_access', 'append_only');

create policy module_access_insert_admin on public.module_access
  for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and (select app.is_admin()));

-- Rank of a level, for comparing them.
create function app.level_rank(level text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case level when 'manage' then 3 when 'edit' then 2 when 'view' then 1 else 0 end
$$;

-- The level a person has in a module (see the top of this file). Security definer so policies on
-- module_access itself can use it; it reads only the caller's own rows, or, for an admin, the
-- person asked about (used by the Users screen).
create function app.module_level_for(person uuid, module text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with role as (
    select g.role
    from public.role_assignment g
    where g.tenant_id = app.tenant_id()
      and g.user_id = person
      and g.kind = 'grant'
      and not exists (
        select 1 from public.role_assignment r
        where r.tenant_id = g.tenant_id and r.kind = 'revoke' and r.revokes_id = g.id
      )
    order by case g.role when 'admin' then 1 when 'member' then 2 else 3 end
    limit 1
  ),
  ceiling as (
    select case (select role from role)
      when 'admin' then 'manage' when 'member' then 'edit' when 'viewer' then 'view' else 'none'
    end as level
  ),
  chosen as (
    select a.level
    from public.module_access a
    where a.tenant_id = app.tenant_id() and a.user_id = person and a.module = module_level_for.module
    order by a.created_at desc, a.id desc
    limit 1
  )
  select case
    when person is distinct from auth.uid() and not coalesce(app.my_role() = 'admin', false) then 'none'
    when (select level from ceiling) = 'manage' then 'manage'
    when (select level from chosen) is null then (select level from ceiling)
    when app.level_rank((select level from chosen)) < app.level_rank((select level from ceiling))
      then (select level from chosen)
    else (select level from ceiling)
  end
$$;

create function app.module_level(module text)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select app.module_level_for(auth.uid(), module)
$$;

create function app.can_read(module text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select app.level_rank(app.module_level(module)) >= 1
$$;

create function app.can_write(module text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select app.level_rank(app.module_level(module)) >= 2
$$;

grant execute on function app.level_rank(text) to authenticated, service_role;
grant execute on function app.module_level_for(uuid, text) to authenticated, service_role;
grant execute on function app.module_level(text) to authenticated, service_role;
grant execute on function app.can_read(text) to authenticated, service_role;
grant execute on function app.can_write(text) to authenticated, service_role;

-- The signed-in person's level in every module, for showing the right menus and buttons.
create function public.my_modules()
returns table (module text, level text)
language sql
stable
security invoker
set search_path = ''
as $$
  select m, app.module_level(m)
  from unnest(array['crm', 'delivery', 'books', 'marketing']) as m
  where app.tenant_id() is not null
$$;
grant execute on function public.my_modules() to authenticated;

-- For the Users screen: everyone's role and module levels. Admins only; others get nothing.
create function public.team_access()
returns table (user_id uuid, display_name text, email text, role text, module text, level text)
language sql
stable
security invoker
set search_path = ''
as $$
  select u.id, u.display_name, u.email,
    (select g.role from public.role_assignment g
      where g.tenant_id = u.tenant_id and g.user_id = u.id and g.kind = 'grant'
        and not exists (select 1 from public.role_assignment r
                        where r.tenant_id = g.tenant_id and r.kind = 'revoke' and r.revokes_id = g.id)
      order by case g.role when 'admin' then 1 when 'member' then 2 else 3 end limit 1),
    m, app.module_level_for(u.id, m)
  from public.app_user u
  cross join unnest(array['crm', 'delivery', 'books', 'marketing']) as m
  where u.tenant_id = app.tenant_id() and app.is_admin()
  order by u.display_name, m
$$;
grant execute on function public.team_access() to authenticated;

-- Swap a standard table's write policies (and, when asked, its read policy) for module-aware
-- ones. Only policies that exist are replaced, so tables whose writes come from server code
-- alone (no insert policy) stay that way.
create function app.apply_module_rules(tbl regclass, module text, gate_reads boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t text := tbl::text;
  tbl_name text := (select relname from pg_class where oid = tbl);
  rule text := format('tenant_id = (select app.tenant_id()) and (select app.can_write(%L))', module);
  op text;
begin
  foreach op in array array['insert', 'update', 'delete'] loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = tbl_name
               and policyname = tbl_name || '_' || op || '_own_tenant') then
      execute format('drop policy %I on %s', tbl_name || '_' || op || '_own_tenant', t);
      if op = 'insert' then
        execute format('create policy %I on %s for insert to authenticated with check (%s)',
          tbl_name || '_insert_own_tenant', t, rule);
      elsif op = 'update' then
        execute format('create policy %I on %s for update to authenticated using (%s) with check (%s)',
          tbl_name || '_update_own_tenant', t, rule, rule);
      else
        execute format('create policy %I on %s for delete to authenticated using (%s)',
          tbl_name || '_delete_own_tenant', t, rule);
      end if;
    end if;
  end loop;
  if gate_reads and exists (select 1 from pg_policies where schemaname = 'public'
                            and tablename = tbl_name and policyname = tbl_name || '_select_own_tenant') then
    execute format('drop policy %I on %s', tbl_name || '_select_own_tenant', t);
    execute format('create policy %I on %s for select to authenticated using (tenant_id = (select app.tenant_id()) and (select app.can_read(%L)))',
      tbl_name || '_select_own_tenant', t, module);
  end if;
end
$$;
revoke all on function app.apply_module_rules(regclass, text, boolean) from public, anon, authenticated;

-- CRM: enquiries. Companies, contacts, the diary and notes are shared by every module and keep
-- the tenant-wide rules.
select app.apply_module_rules('public.enquiry', 'crm', true);

-- Delivery. Engagements stay readable by everyone (quotes and invoices name them); changing them
-- needs Delivery.
select app.apply_module_rules('public.engagement', 'delivery', false);
select app.apply_module_rules('public.engagement_contact', 'delivery', false);
select app.apply_module_rules('public.engagement_gate_check', 'delivery', true);
select app.apply_module_rules('public.programme_task', 'delivery', true);
select app.apply_module_rules('public.programme_link', 'delivery', true);
select app.apply_module_rules('public.time_entry', 'delivery', true);
select app.apply_module_rules('public.discovery_session', 'delivery', true);
select app.apply_module_rules('public.discovery_answer', 'delivery', true);
select app.apply_module_rules('public.client_process', 'delivery', true);
select app.apply_module_rules('public.client_compliance_item', 'delivery', true);
select app.apply_module_rules('public.ai_opportunity', 'delivery', true);
select app.apply_module_rules('public.trial_result', 'delivery', true);
select app.apply_module_rules('public.weekly_report', 'delivery', true);

-- Books.
select app.apply_module_rules('public.expense', 'books', true);

-- Marketing.
select app.apply_module_rules('public.marketing_plan', 'marketing', true);
select app.apply_module_rules('public.marketing_item', 'marketing', true);
select app.apply_module_rules('public.campaign', 'marketing', true);
select app.apply_module_rules('public.campaign_message', 'marketing', true);
select app.apply_module_rules('public.mailing_list', 'marketing', true);
select app.apply_module_rules('public.mailing_list_member', 'marketing', true);
select app.apply_module_rules('public.email_reply', 'marketing', true);

-- Quotes and sales orders belong to CRM, invoices to Books. Either module can read all three
-- (Books invoices from orders; sales sees what was invoiced).
create function app.can_write_sales_kind(kind text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select case when kind = 'invoice' then app.can_write('books') else app.can_write('crm') end
$$;
grant execute on function app.can_write_sales_kind(text) to authenticated, service_role;

drop policy sales_document_select_own_tenant on public.sales_document;
drop policy sales_document_insert_own_tenant on public.sales_document;
drop policy sales_document_update_own_tenant on public.sales_document;
drop policy sales_document_delete_own_tenant on public.sales_document;
create policy sales_document_select_own_tenant on public.sales_document for select to authenticated
  using (tenant_id = (select app.tenant_id())
         and ((select app.can_read('crm')) or (select app.can_read('books'))));
create policy sales_document_insert_own_tenant on public.sales_document for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and app.can_write_sales_kind(kind));
create policy sales_document_update_own_tenant on public.sales_document for update to authenticated
  using (tenant_id = (select app.tenant_id()) and app.can_write_sales_kind(kind))
  with check (tenant_id = (select app.tenant_id()) and app.can_write_sales_kind(kind));
create policy sales_document_delete_own_tenant on public.sales_document for delete to authenticated
  using (tenant_id = (select app.tenant_id()) and app.can_write_sales_kind(kind));

-- A line follows its document.
create function app.can_write_sales_document(doc uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((select app.can_write_sales_kind(d.kind) from public.sales_document d
                   where d.id = doc and d.tenant_id = app.tenant_id()), false)
$$;
grant execute on function app.can_write_sales_document(uuid) to authenticated, service_role;

drop policy sales_line_select_own_tenant on public.sales_line;
drop policy sales_line_insert_own_tenant on public.sales_line;
drop policy sales_line_update_own_tenant on public.sales_line;
drop policy sales_line_delete_own_tenant on public.sales_line;
create policy sales_line_select_own_tenant on public.sales_line for select to authenticated
  using (tenant_id = (select app.tenant_id())
         and ((select app.can_read('crm')) or (select app.can_read('books'))));
create policy sales_line_insert_own_tenant on public.sales_line for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and app.can_write_sales_document(document_id));
create policy sales_line_update_own_tenant on public.sales_line for update to authenticated
  using (tenant_id = (select app.tenant_id()) and app.can_write_sales_document(document_id))
  with check (tenant_id = (select app.tenant_id()) and app.can_write_sales_document(document_id));
create policy sales_line_delete_own_tenant on public.sales_line for delete to authenticated
  using (tenant_id = (select app.tenant_id()) and app.can_write_sales_document(document_id));
