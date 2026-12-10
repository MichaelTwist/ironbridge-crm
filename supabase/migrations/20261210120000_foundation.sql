-- Foundation: the app schema, tenant resolution, row triggers, audit log and the helper that
-- applies the standard rules (RLS, grants, policies, triggers) to a table. Adapted from Project
-- Vystra (vystraiq, foundation and MFA migrations). docs/02 §3; CLAUDE.md hard rules 1-4.

create schema if not exists app;

-- Supabase grants everything on new public objects to anon and authenticated by default.
-- Nothing is granted implicitly: each table gets its grants from app.apply_spine_rules().
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
-- Postgres grants EXECUTE on every new function to PUBLIC unless switched off database-wide
-- (a per-schema rule can't take it away). Functions are granted one by one instead.
alter default privileges for role postgres revoke execute on functions from public;
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role;

-- Tenant of the calling user, from the JWT app_metadata (never from a request parameter), and only
-- for a session that has passed two-factor sign-in (aal2). A session signed in by email alone sees
-- and changes nothing, because every row-level security policy goes through this function.
create function app.tenant_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when auth.jwt() ->> 'aal' = 'aal2'
      then nullif(auth.jwt() -> 'app_metadata' ->> 'tenant_id', '')::uuid
  end
$$;

-- Keeps updated_at/updated_by current and protects identity and ownership columns.
create function app.set_updated()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
    or new.tenant_id is distinct from old.tenant_id
    or new.created_at is distinct from old.created_at
    or new.created_by is distinct from old.created_by then
    raise exception 'id, tenant_id, created_at and created_by cannot be changed'
      using errcode = 'P0001';
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end
$$;

-- Server-stamped columns on insert: users can't backdate a record or claim someone else wrote
-- it. created_at is always the server time, seeds included (historic business dates belong in
-- their own columns). Server paths with no JWT, such as seeds, keep the created_by they supply.
-- Note: the database-wide default no longer grants EXECUTE to PUBLIC, so any new function used
-- in an RLS policy or CHECK constraint must be granted to authenticated explicitly.
create function app.stamp_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  new.created_by := coalesce(auth.uid(), new.created_by);
  if tg_argv[0] in ('standard', 'admin', 'tenant') then
    new.updated_at := now();
    new.updated_by := null;
  end if;
  return new;
end
$$;

-- Append-only guard (hard rule 6). Fires for every role, service_role included.
create function app.block_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only: add a correcting row instead of changing or deleting this one',
    tg_table_name
    using errcode = 'P0001';
end
$$;

-- The event log (hard rule 7). Rows come only from app.write_audit().
create table public.audit_event (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  source text not null check (source in ('user', 'agent', 'sync', 'seed', 'system')),
  action text not null check (action in ('insert', 'update', 'delete')),
  entity_type text not null,
  entity_id uuid not null,
  before jsonb,
  after jsonb,
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id)
);
create index audit_event_entity_idx on public.audit_event (tenant_id, entity_type, entity_id, occurred_at);
comment on table public.audit_event is 'Append-only event log: who changed what, before and after, why and from where.';

create function app.write_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec_tenant uuid;
  rec_id uuid;
  src text := coalesce(nullif(current_setting('app.source', true), ''), 'user');
begin
  -- A signed-in user's write is always 'user'. Only server paths (seed, sync, agent runner)
  -- may declare another source. The service layer sets these with set_config(..., true).
  if auth.role() = 'authenticated' then
    src := 'user';
  end if;

  if tg_op = 'DELETE' then
    rec_tenant := old.tenant_id;
    rec_id := old.id;
  else
    rec_tenant := new.tenant_id;
    rec_id := new.id;
  end if;

  insert into public.audit_event
    (tenant_id, actor_id, source, action, entity_type, entity_id, before, after, reason)
  values (
    rec_tenant,
    auth.uid(),
    src,
    lower(tg_op),
    tg_table_name,
    rec_id,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end,
    left(nullif(current_setting('app.reason', true), ''), 500)
  );
  return null;
end
$$;
revoke all on function app.write_audit() from public, anon, authenticated;

-- Applies the spine rules to a table. Not idempotent: to change the rules for existing tables,
-- write a migration that drops and re-creates their policies and triggers. kind is one of:
--   standard     select within the caller's tenant; insert/update/delete only with a write role
--                (admin or member, app.can_write()); audited; updated_* kept
--   admin        like standard, but writes need the admin role (app.is_admin())
--   append_only  select/insert within the caller's tenant; updates and deletes blocked; audited
--   tenant       the tenant table: a user sees only their own tenant row; no writes
--   audit        audit_event: select within tenant; no direct writes; append-only
create function app.apply_spine_rules(tbl regclass, kind text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t text := tbl::text;
  tbl_name text := (select relname from pg_class where oid = tbl);
  -- (select …) lets Postgres evaluate the tenant once per statement, not once per row.
  tenant_rule text := case when kind = 'tenant' then 'id = (select app.tenant_id())'
                           else 'tenant_id = (select app.tenant_id())' end;
  write_rule text;
begin
  if kind not in ('standard', 'admin', 'append_only', 'tenant', 'audit') then
    raise exception 'unknown kind %', kind;
  end if;

  execute format('alter table %s enable row level security', t);
  execute format('alter table %s force row level security', t);
  execute format('revoke all on table %s from public, anon, authenticated, service_role', t);
  -- No TRUNCATE for anyone (it skips row triggers, so it would skip the audit). The audit log is
  -- read-only even for service_role: its rows come only from app.write_audit().
  if kind = 'audit' then
    execute format('grant select on table %s to service_role', t);
  else
    execute format('grant select, insert, update, delete on table %s to service_role', t);
  end if;

  execute format('create policy %I on %s for select to authenticated using (%s)',
    tbl_name || '_select_own_tenant', t, tenant_rule);

  if kind in ('standard', 'admin') then
    -- Viewers read only: every write also needs a write role (or admin, for 'admin' tables).
    write_rule := tenant_rule || case when kind = 'admin' then ' and (select app.is_admin())'
                                      else ' and (select app.can_write())' end;
    execute format('grant select, insert, update, delete on table %s to authenticated', t);
    execute format('create policy %I on %s for insert to authenticated with check (%s)',
      tbl_name || '_insert_own_tenant', t, write_rule);
    execute format('create policy %I on %s for update to authenticated using (%s) with check (%s)',
      tbl_name || '_update_own_tenant', t, write_rule, write_rule);
    execute format('create policy %I on %s for delete to authenticated using (%s)',
      tbl_name || '_delete_own_tenant', t, write_rule);
  elsif kind = 'append_only' then
    execute format('grant select, insert on table %s to authenticated', t);
    -- the insert policy is created by the table's own migration (it may add conditions)
  else
    execute format('grant select on table %s to authenticated', t);
  end if;

  if kind <> 'audit' then
    execute format('create trigger stamp_insert before insert on %s for each row execute function app.stamp_insert(%L)', t, kind);
  end if;
  if kind in ('standard', 'admin', 'tenant') then
    execute format('create trigger set_updated before update on %s for each row execute function app.set_updated()', t);
  end if;
  if kind in ('append_only', 'audit') then
    execute format('create trigger block_mutation before update or delete on %s for each row execute function app.block_mutation()', t);
    -- TRUNCATE skips row triggers and RLS, so append-only tables block it separately.
    execute format('create trigger block_truncate before truncate on %s for each statement execute function app.block_mutation()', t);
  end if;
  if kind <> 'audit' then
    execute format('create trigger write_audit after insert or update or delete on %s for each row execute function app.write_audit()', t);
  end if;
end
$$;
revoke all on function app.apply_spine_rules(regclass, text) from public, anon, authenticated;

-- Postgres grants EXECUTE to PUBLIC by default. Users may call only the helpers granted below.
revoke execute on all functions in schema app from public;
alter default privileges in schema app revoke execute on functions from public;
grant execute on function app.tenant_id() to authenticated, service_role;

select app.apply_spine_rules('public.audit_event', 'audit');
