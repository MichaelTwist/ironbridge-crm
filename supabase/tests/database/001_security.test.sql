-- Database security tests (run with: supabase test db). Everything happens inside one transaction
-- and is rolled back. Fictional data only.
begin;
select plan(32);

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
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ann', 'Able');
delete from app.enquiry_inbox;
insert into app.enquiry_inbox (tenant_id) values ('a0000000-0000-4000-8000-000000000000');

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

-- 1. Every table in public has row-level security switched on and forced.
reset role;
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)),
  0, 'every public table has row-level security on and forced');

-- 2. Anonymous visitors see nothing.
set local role anon;
select throws_ok($$select * from public.contact$$, '42501', null, 'anon cannot read contacts');
select throws_ok($$select * from public.enquiry$$, '42501', null, 'anon cannot read enquiries');

-- 3. Signed in by email only (aal1): nothing visible.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'aal1');
select is((select count(*)::int from public.organisation), 0, 'aal1 session sees no organisations');
select throws_ok($$insert into public.organisation (tenant_id, name) values ('a0000000-0000-4000-8000-000000000000', 'X')$$,
  '42501', null, 'aal1 session cannot insert');

-- 4. Member of tenant A: sees only A, writes within A, audited.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.organisation), 1, 'member sees only own tenant organisations');
select is((select name from public.organisation), 'A Client Ltd', 'and it is tenant A''s');
select throws_ok($$insert into public.organisation (tenant_id, name) values ('b0000000-0000-4000-8000-000000000000', 'Sneaky')$$,
  '42501', null, 'member cannot insert into another tenant');
select is(pg_temp.affected($q$update public.organisation set name = 'Hacked' where id = 'b2000000-0000-4000-8000-000000000001'$q$),
  0, 'member cannot update another tenant''s row');
select throws_ok($$insert into public.contact (tenant_id, organisation_id, first_name, last_name) values ('a0000000-0000-4000-8000-000000000000', 'b2000000-0000-4000-8000-000000000001', 'X', 'Y')$$,
  '23503', null, 'a contact cannot point at another tenant''s organisation');
select lives_ok($$insert into public.organisation (id, tenant_id, name) values ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'New Prospect')$$,
  'member can add an organisation');
select is((select created_by from public.organisation where id = 'a2000000-0000-4000-8000-000000000002'),
  'aaaaaaaa-0000-4000-8000-000000000002'::uuid, 'created_by is stamped by the server');
select is((select count(*)::int from public.audit_event where entity_id = 'a2000000-0000-4000-8000-000000000002' and action = 'insert' and actor_id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  1, 'the insert is in the audit trail with the actor');
select throws_ok($$insert into public.audit_event (tenant_id, source, action, entity_type, entity_id) values ('a0000000-0000-4000-8000-000000000000', 'user', 'insert', 'x', gen_random_uuid())$$,
  '42501', null, 'nobody writes the audit trail directly');
select throws_ok($$insert into public.role_assignment (tenant_id, kind, user_id, role) values ('a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000003', 'admin')$$,
  '42501', null, 'a member cannot grant roles');
select is(pg_temp.affected($q$update public.app_user set display_name = 'Me' where id = 'aaaaaaaa-0000-4000-8000-000000000002'$q$),
  0, 'a member cannot edit users (admin only)');

-- 5. Engagement numbers.
select lives_ok($$insert into public.engagement (id, tenant_id, title, organisation_id, start_date) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'First', 'a2000000-0000-4000-8000-000000000001', '2027-02-01'),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Second', 'a2000000-0000-4000-8000-000000000001', '2027-03-01')$$,
  'member can add engagements without a number');
select results_eq($$select ref from public.engagement order by ref$$, $$values ('ENG-2027-001'), ('ENG-2027-002')$$,
  'engagements are numbered ENG-YYYY-NNN in order');
select throws_ok($$update public.engagement set ref = 'ENG-2027-099' where id = 'a4000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'an engagement number cannot be changed');
select throws_ok($$insert into public.note (tenant_id, body) values ('a0000000-0000-4000-8000-000000000000', 'orphan')$$,
  '23514', null, 'a note must belong to exactly one record');

-- 6. Viewer: reads, never writes.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.organisation), 2, 'viewer can read');
select throws_ok($$insert into public.organisation (tenant_id, name) values ('a0000000-0000-4000-8000-000000000000', 'X')$$,
  '42501', null, 'viewer cannot insert');
select is(pg_temp.affected($q$update public.organisation set name = 'X'$q$), 0, 'viewer cannot update');
select is(pg_temp.affected($q$delete from public.contact$q$), 0, 'viewer cannot delete');

-- 7. Admin: grants and revokes are append-only rows.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.role_assignment (tenant_id, kind, user_id, revokes_id) values ('a0000000-0000-4000-8000-000000000000', 'revoke', 'aaaaaaaa-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003')$$,
  'admin can revoke a role');
select throws_ok($$update public.role_assignment set role = 'admin' where id = 'a1000000-0000-4000-8000-000000000002'$$,
  null, null, 'role rows cannot be changed');
select throws_ok($$insert into public.role_assignment (tenant_id, kind, user_id, revokes_id) values ('a0000000-0000-4000-8000-000000000000', 'revoke', 'aaaaaaaa-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'an admin cannot revoke their own admin role');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.organisation), 2, 'a revoked user still in the tenant reads (tenant from sign-in)');
select is((select role from public.my_access()), null, 'but has no role any more');

-- 8. Website enquiries.
reset role;
set local role anon;
select is(public.submit_enquiry('Web Visitor', 'Visitor@Example.com', 'Hello', 'Visitor Co', '1-9'), true, 'anon can submit an enquiry');
select is(public.submit_enquiry('Bot', 'bot@example.com', 'spam', null, null, 'filled'), false, 'a filled honeypot is quietly refused');
reset role;
select is((select count(*)::int from public.enquiry where email = 'visitor@example.com' and tenant_id = 'a0000000-0000-4000-8000-000000000000' and source = 'website'),
  1, 'the enquiry lands in the inbox tenant with a lower-cased email');

select * from finish();
rollback;
