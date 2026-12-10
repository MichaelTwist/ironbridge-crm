-- Weekly progress report tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(11);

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

reset role;
insert into public.engagement (id, tenant_id, title, organisation_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001');
insert into public.programme_task (id, tenant_id, engagement_id, name, percent_complete) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Task 1', 0);

-- 1. completed_on follows percent_complete, and a user can't set it by hand.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
update public.programme_task set percent_complete = 100 where id = 'a5000000-0000-4000-8000-000000000001';
select is((select completed_on from public.programme_task where id = 'a5000000-0000-4000-8000-000000000001'),
  (now() at time zone 'Europe/London')::date, 'reaching 100% stamps today''s London date');
update public.programme_task set completed_on = '2020-01-01' where id = 'a5000000-0000-4000-8000-000000000001';
select is((select completed_on from public.programme_task where id = 'a5000000-0000-4000-8000-000000000001'),
  (now() at time zone 'Europe/London')::date, 'the completion date can''t be changed by hand');
update public.programme_task set percent_complete = 90 where id = 'a5000000-0000-4000-8000-000000000001';
select is((select completed_on from public.programme_task where id = 'a5000000-0000-4000-8000-000000000001'),
  null, 'dropping below 100% clears it');

-- 2. Users can't write reports, even admins; the Edge Function's helpers are service-role only.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.weekly_report (tenant_id, week_start, report_date, report)
  values ('a0000000-0000-4000-8000-000000000000', '2027-01-11', '2027-01-11', '{}')$$,
  '42501', null, 'an admin cannot write a report');
select throws_ok($$select public.record_weekly_report('a0000000-0000-4000-8000-000000000000', '2027-01-11', '2027-01-11', '{}', 0, 0, 0)$$,
  '42501', null, 'a user cannot call record_weekly_report');
select throws_ok($$select public.check_weekly_report_secret('guess')$$,
  '42501', null, 'a user cannot test the report secret');

-- 3. The service role records a report (one per week) and its email, audited as 'system'.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select isnt(public.record_weekly_report('a0000000-0000-4000-8000-000000000000', '2027-01-11', '2027-01-11', '{"version":1}', 1, 0, 2), null,
  'the service role records a report');
select public.record_weekly_report('a0000000-0000-4000-8000-000000000000', '2027-01-11', '2027-01-12', '{"version":1}', 0, 1, 2);
select public.record_weekly_report('b0000000-0000-4000-8000-000000000000', '2027-01-11', '2027-01-11', '{"version":1}', 0, 0, 1);
select public.record_weekly_report_email(
  (select id from public.weekly_report where tenant_id = 'a0000000-0000-4000-8000-000000000000'),
  '2027-01-11 07:00:05+00', 'a.admin@example.com', null);
reset role;
select is((select count(*)::int from public.weekly_report where tenant_id = 'a0000000-0000-4000-8000-000000000000'), 1,
  'a re-run in the same week replaces the report');
select is((select source from public.audit_event where entity_type = 'weekly_report' order by occurred_at desc limit 1),
  'system', 'report writes are audited as system');

-- 4. Each tenant sees only its own reports.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.weekly_report), 1, 'a viewer sees their tenant''s report only');
select is((select emailed_to from public.weekly_report), 'a.admin@example.com', 'the email is recorded');

select * from finish();
rollback;
