-- Whole-credit charging with a per-client charging unit (fictional data only).
begin;
select plan(12);

-- Fixtures as in 016: tenant A (admin, member), tenant B (admin), and a client sign-in with no tenant.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', now(), '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}'),
  ('cccccccc-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cara.client@example.com', now(), '{}');
insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a'),
  ('b0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', 'Tenant B', 'tenant-b');
insert into public.app_user (id, tenant_id, display_name, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Admin', 'a.admin@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'A Member', 'a.member@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Admin', 'b.admin@example.com');
insert into public.role_assignment (id, tenant_id, kind, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000002', 'member'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'grant', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Cara Client Ltd'),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Other Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name, email) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Cara', 'Client', 'Cara.Client@Example.com'),
  ('a3000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'No', 'Email', null),
  ('a3000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000002', 'Ollie', 'Other', 'cara.client@example.com');
insert into public.engagement (id, tenant_id, ref, title, organisation_id, status, summary) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'ENG-2026-901', 'Cara job', 'a2000000-0000-4000-8000-000000000001', 'active', null),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'ENG-2026-902', 'Other job', 'a2000000-0000-4000-8000-000000000002', 'active', null);
create function pg_temp.staff(uid uuid, tenant uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
  set local role authenticated;
$$;
create function pg_temp.client(aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000001',
    'role', 'authenticated', 'aal', aal, 'email', 'cara.client@example.com', 'app_metadata', '{}'::json)::text, true);
  set local role authenticated;
$$;

-- 1. Settings: a default of 1 for every tenant, and a client's own unit is empty until set.
select is((select default_credit_unit from public.framework_setting where tenant_id = 'a0000000-0000-4000-8000-000000000000'),
  1.0, 'every charge rounds up to whole credits by default');
select is((select credit_unit from public.organisation where id = 'a2000000-0000-4000-8000-000000000001'),
  null, 'a client uses the default until given its own unit');

-- 2. Checklist items carry no credits; their weight is in the stage's tasks (full FORGE 51).
select is((select coalesce(sum(credits), 0) from public.framework_gate_item where tenant_id = 'a0000000-0000-4000-8000-000000000000'),
  0.0, 'checklist items are not charged separately');
select is((select sum(credits) from public.framework_task_template where tenant_id = 'a0000000-0000-4000-8000-000000000000'),
  51.0, 'the full framework weighs 51 whole credits');
select is((select count(*)::int from public.framework_task_template where tenant_id = 'a0000000-0000-4000-8000-000000000000'
  and credits <> trunc(credits)), 0, 'every standard task is a whole number of credits');
select app.fold_gate_credits('a0000000-0000-4000-8000-000000000000');
select is((select sum(credits) from public.framework_task_template where tenant_id = 'a0000000-0000-4000-8000-000000000000'),
  51.0, 'folding again changes nothing');

-- 3. Only an admin sets a client's unit, and only within the allowed range.
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$update public.organisation set credit_unit = 0.5 where id = 'a2000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'a member cannot change how a client is charged');
select lives_ok($$update public.organisation set phone = '01632 960000' where id = 'a2000000-0000-4000-8000-000000000001'$$,
  'a member can still edit the client''s other details');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$update public.organisation set credit_unit = 0 where id = 'a2000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'a unit of 0 is refused');
select lives_ok($$update public.organisation set credit_unit = 0.5 where id = 'a2000000-0000-4000-8000-000000000001'$$,
  'an admin can charge one client by the half');

-- 4. The client's portal gets its own unit (the default for any other client).
reset role;
insert into public.portal_access (tenant_id, contact_id) values
  ('a0000000-0000-4000-8000-000000000000', 'a3000000-0000-4000-8000-000000000001');
select pg_temp.client();
select is((public.portal_view() -> 'framework' ->> 'credit_unit')::numeric, 0.5, 'the portal uses the client''s own unit');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
update public.organisation set credit_unit = null where id = 'a2000000-0000-4000-8000-000000000001';
reset role;
select pg_temp.client();
select is((public.portal_view() -> 'framework' ->> 'credit_unit')::numeric, 1.0, 'and the default when it has none');

reset role;
select * from finish();
rollback;
