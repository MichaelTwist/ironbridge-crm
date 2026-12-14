-- Access per module (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(24);

-- Fixtures: tenant A (admin, member, viewer) and tenant B (admin).
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.viewer@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}');
insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a'),
  ('b0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', 'Tenant B', 'tenant-b');
insert into public.app_user (id, tenant_id, display_name, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Admin', 'a.admin@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'A Member', 'a.member@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'A Viewer', 'a.viewer@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Admin', 'b.admin@example.com');
insert into public.role_assignment (id, tenant_id, kind, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000002', 'member'),
  ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000003', 'viewer'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'grant', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd');

create function pg_temp.sign_in(uid uuid, tenant uuid, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal,
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
  set local role authenticated;
$$;
create function pg_temp.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function pg_temp.affected(text) to authenticated;

-- 1. RLS is on and the table is append-only.
select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.module_access'::regclass),
  'module_access has forced row-level security');

-- 2. With no rows, levels come from the role, so nothing changes for anyone.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is((select string_agg(module || '=' || level, ',' order by module) from public.my_modules()),
  'books=manage,crm=manage,delivery=manage,marketing=manage', 'an admin manages every module');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select string_agg(module || '=' || level, ',' order by module) from public.my_modules()),
  'books=edit,crm=edit,delivery=edit,marketing=edit', 'a member edits every module by default');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select string_agg(module || '=' || level, ',' order by module) from public.my_modules()),
  'books=view,crm=view,delivery=view,marketing=view', 'a viewer views every module by default');

-- 3. Only an admin sets levels.
select throws_ok($$insert into public.module_access (tenant_id, user_id, module, level)
  values ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000003', 'books', 'manage')$$,
  '42501', null, 'a viewer cannot set access');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.module_access (tenant_id, user_id, module, level)
  values ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'books', 'manage')$$,
  '42501', null, 'a member cannot raise their own access');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
insert into public.module_access (tenant_id, user_id, module, level) values
  ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'books', 'none'),
  ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'marketing', 'view'),
  ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000003', 'crm', 'manage'),
  ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000001', 'books', 'none');
insert into public.marketing_plan (tenant_id, name) values ('a0000000-0000-4000-8000-000000000000', 'Launch plan');
select throws_ok($$update public.module_access set level = 'edit'$$, '42501', null, 'access rows cannot be changed');
select is((select count(*)::int from public.team_access()), 12, 'an admin sees everyone''s access');

-- 4. A row lowers a level but never lifts it above the role; admins always manage.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select string_agg(module || '=' || level, ',' order by module) from public.my_modules()),
  'books=none,crm=edit,delivery=edit,marketing=view', 'the member''s lowered levels apply');
select is((select count(*)::int from public.team_access()), 0, 'only an admin sees the team''s access');
select is(app.module_level_for('aaaaaaaa-0000-4000-8000-000000000001', 'crm'), 'none',
  'a member cannot look up someone else''s level');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is(app.module_level('crm'), 'view', 'a viewer given manage still only views');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is(app.module_level('books'), 'manage', 'an admin always manages');

-- 5. Quotes belong to CRM, invoices to Books.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.sales_document (id, tenant_id, kind, organisation_id, title)
  values ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'quote',
    'a2000000-0000-4000-8000-000000000001', 'Discovery')$$, 'a member with CRM edit makes a quote');
select lives_ok($$insert into public.sales_line (tenant_id, document_id, description, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'Mapping', 100)$$,
  'and adds a line to it');
select throws_ok($$insert into public.sales_document (tenant_id, kind, organisation_id, title)
  values ('a0000000-0000-4000-8000-000000000000', 'invoice', 'a2000000-0000-4000-8000-000000000001', 'Bill')$$,
  '42501', null, 'without Books, the member cannot make an invoice');
select throws_ok($$insert into public.expense (tenant_id, category_id, supplier, spent_on, net)
  select 'a0000000-0000-4000-8000-000000000000', id, 'Train', '2026-12-01', 10 from public.expense_category limit 1$$,
  '42501', null, 'without Books, the member cannot add an expense');
select is((select count(*)::int from public.sales_document), 1, 'the member still sees the quote (CRM)');

-- 6. Marketing at view: read, not write.
select is((select count(*)::int from public.marketing_plan), 1, 'at Marketing view, the member reads plans');
select is(pg_temp.affected($$update public.marketing_plan set name = name$$), 0,
  'at Marketing view, the member changes no plans');
select throws_ok($$insert into public.mailing_list (tenant_id, name) values ('a0000000-0000-4000-8000-000000000000', 'List')$$,
  '42501', null, 'at Marketing view, the member cannot add a mailing list');

-- 7. Shared records stay shared.
select lives_ok($$insert into public.contact (tenant_id, organisation_id, first_name, last_name)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Bea', 'Baker')$$,
  'companies and contacts stay open to every module');

-- 8. A viewer still can't write anywhere.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.sales_document (tenant_id, kind, organisation_id, title)
  values ('a0000000-0000-4000-8000-000000000000', 'quote', 'a2000000-0000-4000-8000-000000000001', 'Q')$$,
  '42501', null, 'a viewer cannot make a quote');

-- 9. Before two-factor sign-in, nothing.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'aal1');
select is((select count(*)::int from public.my_modules()), 0, 'no module levels before two-factor sign-in');

select * from finish();
rollback;
