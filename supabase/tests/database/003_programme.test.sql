-- Programme tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(9);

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
insert into public.engagement (id, tenant_id, title, organisation_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001'),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Another A job', 'a2000000-0000-4000-8000-000000000001'),
  ('b4000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B job', 'b2000000-0000-4000-8000-000000000001');
insert into public.programme_task (id, tenant_id, engagement_id, name) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Task 1'),
  ('a5000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Task 2'),
  ('a5000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000002', 'Other job task'),
  ('b5000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'b4000000-0000-4000-8000-000000000001', 'B task');

-- 1. A member plans within their tenant; links stay inside one engagement.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.programme_task (tenant_id, engagement_id, name, duration_days)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Workshop', 2)$$,
  'a member can add a programme task');
select lives_ok($$insert into public.programme_link (tenant_id, engagement_id, predecessor_id, successor_id)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001',
          'a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002')$$,
  'a member can link two tasks of the same engagement');
select throws_ok($$insert into public.programme_link (tenant_id, engagement_id, predecessor_id, successor_id)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001',
          'a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000003')$$,
  '23503', null, 'a link cannot reach a task in another engagement');
select throws_ok($$insert into public.programme_task (tenant_id, engagement_id, name)
  values ('a0000000-0000-4000-8000-000000000000', 'b4000000-0000-4000-8000-000000000001', 'Sneaky')$$,
  '23503', null, 'a task cannot point at another tenant''s engagement');
select is((select count(*)::int from public.programme_task), 4, 'a member sees only their tenant''s tasks');
select throws_ok($$insert into public.non_working_day (tenant_id, day, name)
  values ('a0000000-0000-4000-8000-000000000000', '2027-06-01', 'Team day')$$,
  '42501', null, 'only an admin changes non-working days');

-- 2. A viewer reads but can't plan.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$update public.programme_task set percent_complete = 50$$), 0,
  'a viewer cannot change programme tasks');

-- 3. An admin sets non-working days; another tenant sees none of A's.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.non_working_day (tenant_id, day, name)
  values ('a0000000-0000-4000-8000-000000000000', '2027-06-01', 'Team day')$$,
  'an admin can add a closure day');
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.non_working_day where day = '2027-06-01'), 0,
  'another tenant cannot see A''s closure days');

select * from finish();
rollback;
